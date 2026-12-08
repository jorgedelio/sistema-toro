import { Router } from 'express';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { listarReglas, obtenerRegla, ejecutarRegla, sincronizarBell } from '../automatizaciones/index.js';
import { logDesdeReq } from '../services/log.js';

const r = Router();

// Lista las reglas definidas en código + su estado runtime (fila de Automatizacion).
// Default-active: sin fila = activa.
r.get('/', ah(async (req, res) => {
  const filas = await prisma.automatizacion.findMany();
  res.json(listarReglas().map((regla) => {
    const fila = filas.find((f) => f.reglaKey === regla.key && f.empresaId == null);
    return {
      key: regla.key,
      trigger: regla.trigger,
      accion: regla.accion,
      evento: regla.evento || null,
      cron: regla.cron || null,
      tieneBell: typeof regla.bell === 'function',
      activa: fila ? fila.activa : true,
      config: fila?.config || null,
    };
  }));
}));

// Disparo MANUAL de una regla (cualquier trigger). Ejecuta evaluar()+acción vía el
// motor (misma idempotencia que el barrido) y, si la regla aporta a la campana,
// sincroniza el bell para reflejar el efecto de inmediato.
r.post('/:key/ejecutar', ah(async (req, res) => {
  const regla = obtenerRegla(req.params.key);
  if (!regla) return res.status(404).json({ error: `Regla no encontrada: ${req.params.key}` });
  const resumen = await ejecutarRegla(regla, { manual: true, payload: req.body?.payload });
  if (typeof regla.bell === 'function') await sincronizarBell();
  logDesdeReq(req, { accion: 'EJECUTAR_AUTOMATIZACION', entidadTipo: 'SISTEMA', entidadNombre: regla.key, valorDespues: { disparadas: resumen.disparadas, saltadasIdempotencia: resumen.saltadasIdempotencia } });
  res.json(resumen);
}));

// Estado runtime: activar/desactivar una regla o ajustar su config tuneable
// (override ADITIVO sobre Configuracion; empresaId opcional para scope por empresa).
r.patch('/:key', ah(async (req, res) => {
  const regla = obtenerRegla(req.params.key);
  if (!regla) return res.status(404).json({ error: `Regla no encontrada: ${req.params.key}` });
  const empresaId = req.body.empresaId != null ? Number(req.body.empresaId) : null;
  const datos = {};
  if (req.body.activa !== undefined) datos.activa = !!req.body.activa;
  if (req.body.config !== undefined) datos.config = req.body.config;

  const existente = await prisma.automatizacion.findFirst({ where: { reglaKey: regla.key, empresaId } });
  const fila = existente
    ? await prisma.automatizacion.update({ where: { id: existente.id }, data: datos })
    : await prisma.automatizacion.create({ data: { reglaKey: regla.key, empresaId, activa: true, ...datos } });
  logDesdeReq(req, { accion: 'EDITAR', entidadTipo: 'SISTEMA', entidadNombre: `Automatización ${regla.key}`, valorDespues: datos });
  res.json(fila);
}));

export default r;
