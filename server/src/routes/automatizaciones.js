import { Router } from 'express';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { listarReglas, obtenerRegla, ejecutarRegla, sincronizarBell } from '../automatizaciones/index.js';
import { CLAVE_CICLO, ORDEN_CICLO } from '../automatizaciones/reglas/ciclo-financiero.js';
import { cicloFinancieroHabilitado } from '../automatizaciones/flags.js';
import { requiereCapacidad } from '../permisos/capacidades.js';
import { logDesdeReq } from '../services/log.js';

const r = Router();

// Contador por regla: su propio contar() o los SUCCESS del ledger. Las reglas
// sin ledger (idempotente: false, solo campana) no llevan contador.
async function contadores(reglas) {
  const grupos = await prisma.automatizacionEjecucion.groupBy({
    by: ['reglaKey'], where: { status: 'SUCCESS' }, _count: { _all: true },
  });
  const porLedger = new Map(grupos.map((g) => [g.reglaKey, g._count._all]));
  const resultado = new Map();
  for (const regla of reglas) {
    if (regla.contar) resultado.set(regla.key, await regla.contar({ db: prisma }));
    else if (regla.idempotente !== false && regla.trigger !== 'MANUAL') resultado.set(regla.key, porLedger.get(regla.key) || 0);
    else resultado.set(regla.key, null);
  }
  return resultado;
}

// Lista las reglas definidas en código + su estado runtime (fila de Automatizacion).
// Default-active: sin fila = activa. Incluye el estado del ciclo financiero.
r.get('/', ah(async (req, res) => {
  const reglas = listarReglas();
  const [filas, cuentas, ultimoCiclo] = await Promise.all([
    prisma.automatizacion.findMany(),
    contadores(reglas),
    prisma.automatizacionEjecucion.findFirst({
      where: { reglaKey: CLAVE_CICLO, status: 'SUCCESS' }, orderBy: { createdAt: 'desc' }, select: { createdAt: true },
    }),
  ]);
  res.json({
    ciclo: { automatico: cicloFinancieroHabilitado(), ultimo: ultimoCiclo?.createdAt || null },
    reglas: reglas.map((regla) => {
      const fila = filas.find((f) => f.reglaKey === regla.key && f.empresaId == null);
      return {
        key: regla.key,
        nombre: regla.nombre || regla.key,
        descripcion: regla.descripcion || '',
        grupo: regla.grupo || 'sistema',
        orquestador: !!regla.orquestador,
        enCiclo: ORDEN_CICLO.includes(regla.key),
        trigger: regla.trigger,
        accion: regla.accion,
        evento: regla.evento || null,
        cron: regla.cron || null,
        tieneBell: typeof regla.bell === 'function',
        activa: fila ? fila.activa : true,
        config: fila?.config || null,
        contador: cuentas.get(regla.key),
      };
    }),
  });
}));

// Registro del piloto automático: lo que hicieron las reglas (rastro del motor)
// y los ciclos ejecutados a mano. Los 40 más recientes, como el Backoffice.
r.get('/registro', ah(async (req, res) => {
  const limite = Math.min(Number(req.query.limite) || 40, 200);
  const filas = await prisma.logActividad.findMany({
    where: { accion: { in: ['AUTOMATIZACION', 'EJECUTAR_AUTOMATIZACION'] } },
    orderBy: { creadoEn: 'desc' },
    take: limite * 2, // margen para los rastros que se filtran abajo
    select: { id: true, creadoEn: true, usuarioNombre: true, accion: true, entidadNombre: true, valorDespues: true },
  });
  const nombres = new Map(listarReglas().map((regla) => [regla.key, regla.nombre || regla.key]));
  // Una corrida a mano deja dos rastros: el del motor (periodo manual:…) y el
  // de quien la pidió, que dice quién fue y cuántas acciones hubo. Se muestra solo este.
  const visibles = filas.filter((f) => !String(f.valorDespues?.periodo || '').startsWith('manual:'));
  res.json(visibles.slice(0, limite).map((f) => {
    const key = f.accion === 'AUTOMATIZACION' ? f.valorDespues?.regla : f.entidadNombre;
    return {
      id: f.id,
      fecha: f.creadoEn,
      regla: nombres.get(key) || key || 'Automatización',
      texto: f.accion === 'AUTOMATIZACION'
        ? f.entidadNombre
        : `${f.usuarioNombre} la ejecutó a mano · ${f.valorDespues?.disparadas ?? 0} acciones`,
    };
  }));
}));

// «Ejecutar ciclo ahora» (acción `ciclo` del Backoffice): corre las reglas
// financieras en orden F1, con o sin FINANZAS_CICLO_ENABLED.
r.post('/ciclo', requiereCapacidad('ciclo'), ah(async (req, res) => {
  const resumen = await ejecutarRegla(obtenerRegla(CLAVE_CICLO), { manual: true });
  const resultado = resumen.resultados[0] || {};
  const acciones = resultado.acciones || 0;
  logDesdeReq(req, {
    accion: 'EJECUTAR_AUTOMATIZACION', entidadTipo: 'SISTEMA', entidadNombre: CLAVE_CICLO,
    valorDespues: { disparadas: acciones, fallidas: resultado.fallidas || 0 },
  });
  if (!resumen.ok && !resultado.ok) return res.status(500).json({ error: resultado.error || 'El ciclo falló; revisa el registro.' });
  res.json({
    acciones,
    fallidas: resultado.fallidas || 0,
    detalle: resultado.detalle || [],
    mensaje: acciones ? `Ciclo completo: ${acciones} ${acciones === 1 ? 'acción automática' : 'acciones automáticas'}` : 'Ciclo completo: nada nuevo que hacer',
  });
}));

// Disparo MANUAL de una regla (cualquier trigger). Ejecuta evaluar()+acción vía el
// motor (misma idempotencia que el barrido) y, si la regla aporta a la campana,
// sincroniza el bell para reflejar el efecto de inmediato.
r.post('/:key/ejecutar', requiereCapacidad('ciclo'), ah(async (req, res) => {
  const regla = obtenerRegla(req.params.key);
  if (!regla) return res.status(404).json({ error: `Regla no encontrada: ${req.params.key}` });
  const resumen = await ejecutarRegla(regla, { manual: true, payload: req.body?.payload });
  if (typeof regla.bell === 'function') await sincronizarBell();
  logDesdeReq(req, { accion: 'EJECUTAR_AUTOMATIZACION', entidadTipo: 'SISTEMA', entidadNombre: regla.key, valorDespues: { disparadas: resumen.disparadas, saltadasIdempotencia: resumen.saltadasIdempotencia } });
  res.json(resumen);
}));

// Estado runtime: activar/desactivar una regla o ajustar su config tuneable
// (override ADITIVO sobre Configuracion). Siempre la fila global (empresaId null):
// con la empresa única ya no hay overrides por empresa. Capacidad `config`
// (togRegla del Backoffice).
r.patch('/:key', requiereCapacidad('config'), ah(async (req, res) => {
  const regla = obtenerRegla(req.params.key);
  if (!regla) return res.status(404).json({ error: `Regla no encontrada: ${req.params.key}` });
  if (regla.orquestador && req.body.activa !== undefined) {
    return res.status(400).json({ error: 'El ciclo financiero no se apaga: apaga las reglas que no quieras que corra.' });
  }
  const empresaId = null;
  const datos = {};
  if (req.body.activa !== undefined) datos.activa = !!req.body.activa;
  if (req.body.config !== undefined) datos.config = req.body.config;

  const existente = await prisma.automatizacion.findFirst({ where: { reglaKey: regla.key, empresaId } });
  const fila = existente
    ? await prisma.automatizacion.update({ where: { id: existente.id }, data: datos })
    : await prisma.automatizacion.create({ data: { reglaKey: regla.key, empresaId, activa: true, ...datos } });
  const verbo = datos.activa === undefined ? 'ajustada' : datos.activa ? 'activada' : 'desactivada';
  logDesdeReq(req, { accion: 'EDITAR', entidadTipo: 'SISTEMA', entidadNombre: `Regla «${regla.nombre || regla.key}» ${verbo}`, valorDespues: datos });
  res.json(fila);
}));

export default r;
