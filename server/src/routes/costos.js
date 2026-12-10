import { Router } from 'express';
import multer from 'multer';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { softDelete } from '../utils/softDelete.js';
import { num, fecha } from '../utils/filtros.js';
import { idEmpresaUnica } from '../services/empresa.js';
import { r2Disponible, subirArchivo, descargarArchivo, eliminarArchivo } from '../services/storage.js';
import { logDesdeReq, diffCampos } from '../services/log.js';
import { requiereCapacidad } from '../permisos/capacidades.js';
import { ahoraGT } from '../automatizaciones/types.js';
import { ejecutarRegla } from '../automatizaciones/motor.js';
import autoAprobarRegla from '../automatizaciones/reglas/auto-aprobar.js';
import { pagarSiYaSalio } from '../services/tesoreria.js';
import {
  validarGasto, registrarGasto, buscarGasto, aprobar, rechazar, pagar, anotarFactura,
  reaprobarSiCambia, conDerivados, APROBADOR_AUTOMATICO,
} from '../services/cuentasPagar.js';

const r = Router();

const CAMPOS_COSTO = ['proyectoId', 'pautaId', 'colaboradorId', 'descripcion', 'monto', 'moneda', 'tipo', 'periodicidad', 'fecha'];
const nombreCosto = (c) => `${c?.descripcion || 'Costo'}${c?.monto != null ? ` — ${c.moneda === 'USD' ? '$' : 'Q'}${Number(c.monto).toLocaleString('es-GT')}` : ''}`;

// Comprobantes adjuntos (mismo patrón que oportunidades/:id/archivo):
// no exponer las claves R2 al cliente — solo metadatos (índice, nombre, tamaño).
const TIPOS_ARCHIVO = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg' };
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => (TIPOS_ARCHIVO[file.mimetype] ? cb(null, true) : cb(Object.assign(new Error('Formato no permitido: usa PDF, PNG o JPG'), { status: 400 }))),
});
const comprobantesMeta = (arr) => (Array.isArray(arr) ? arr : []).map((a, idx) => ({ idx, nombre: a.nombre, tam: a.tam }));
const conMeta = (c) => (c ? { ...c, comprobantes: comprobantesMeta(c.comprobantes) } : c);

r.get('/', ah(async (req, res) => {
  const where = {};
  if (req.query.proyectoId) where.proyectoId = Number(req.query.proyectoId);
  if (req.query.pautaId) where.pautaId = Number(req.query.pautaId);
  if (req.query.tipo) where.tipo = req.query.tipo;
  if (['POR_APROBAR', 'APROBADA', 'RECHAZADA', 'PAGADA'].includes(req.query.estadoPago)) where.estadoPago = req.query.estadoPago;
  const costos = await prisma.costo.findMany({
    where,
    orderBy: [{ fecha: 'desc' }, { id: 'desc' }],
    include: { proyecto: true, pauta: true, colaborador: true },
  });
  const ahora = ahoraGT();
  res.json(costos.map((c) => conDerivados(conMeta(c), ahora)));
}));

r.post('/', ah(async (req, res) => {
  const { proyectoId, pautaId, colaboradorId, descripcion, monto, moneda, tipo, periodicidad, fecha: f } = req.body;
  const costo = await prisma.costo.create({
    data: {
      empresaId: await idEmpresaUnica(),
      proyectoId: num(proyectoId) || null,
      pautaId: num(pautaId) || null,
      colaboradorId: num(colaboradorId) || null,
      descripcion,
      monto: num(monto) ?? 0,
      moneda,
      tipo,
      periodicidad,
      fecha: fecha(f) || new Date(),
    },
  });
  logDesdeReq(req, { accion: 'CREAR', entidadTipo: 'COSTO', entidadId: costo.id, entidadNombre: nombreCosto(costo) });
  res.status(201).json(costo);
}));

r.put('/:id', ah(async (req, res) => {
  const { proyectoId, pautaId, colaboradorId, descripcion, monto, moneda, tipo, periodicidad, fecha: f } = req.body;
  const antes = await prisma.costo.findUnique({ where: { id: Number(req.params.id) } });
  const costo = await prisma.costo.update({
    where: { id: Number(req.params.id) },
    data: {
      ...reaprobarSiCambia(antes, num(monto), moneda),
      proyectoId: num(proyectoId) || null,
      pautaId: num(pautaId) || null,
      colaboradorId: num(colaboradorId) || null,
      descripcion,
      monto: num(monto),
      moneda,
      tipo,
      periodicidad,
      fecha: fecha(f),
    },
  });
  const diff = diffCampos(antes, costo, CAMPOS_COSTO);
  logDesdeReq(req, { accion: 'EDITAR', entidadTipo: 'COSTO', entidadId: costo.id, entidadNombre: nombreCosto(costo), valorAntes: diff?.antes, valorDespues: diff?.despues });
  res.json(costo);
}));

r.delete('/:id', ah(async (req, res) => {
  const antes = await prisma.costo.findUnique({ where: { id: Number(req.params.id) } });
  await softDelete('costo', req.params.id, req.usuario);
  logDesdeReq(req, { accion: 'ELIMINAR', entidadTipo: 'COSTO', entidadId: Number(req.params.id), entidadNombre: antes ? nombreCosto(antes) : null });
  res.json({ ok: true });
}));

// ── Cuentas por pagar (TORO Backoffice, Fase 3A) ──
// Registrar (crear) → aprobar / rechazar (solo `aprobar`) → pagar (solo
// `pagar`, aprobado y con factura). La factura la anota quien paga.
const nombreUsuario = (req) => req.usuario?.nombre || req.usuario?.email || 'Usuario';
const nombreGasto = (c) => `Gasto N.º ${c.id}: ${nombreCosto(c)}`;

// a6 en el momento (al registrar y al anotar la factura): pasa por el motor
// para respetar si la regla está apagada y dejar su registro.
async function autoAprobar(costoId) {
  await ejecutarRegla(autoAprobarRegla, { payload: { costoId } });
  return prisma.costo.findFirst({ where: { id: costoId, eliminado: false } });
}

r.post('/gastos', requiereCapacidad('crear'), ah(async (req, res) => {
  const datos = await validarGasto(prisma, req.body);
  let costo = await registrarGasto(prisma, datos, { empresaId: await idEmpresaUnica(), ahora: ahoraGT() });
  logDesdeReq(req, { accion: 'CREAR', entidadTipo: 'COSTO', entidadId: costo.id, entidadNombre: nombreGasto(costo) });
  costo = await autoAprobar(costo.id);
  const solo = costo.estadoPago === 'APROBADA';
  res.status(201).json({ costo, mensaje: solo ? 'Gasto aprobado automáticamente (bajo umbral)' : 'Gasto enviado a aprobación' });
}));

r.post('/:id/factura', requiereCapacidad('pagar'), ah(async (req, res) => {
  let costo = await anotarFactura(prisma, req.params.id, req.body.numeroFactura);
  logDesdeReq(req, { accion: 'EDITAR', entidadTipo: 'COSTO', entidadId: costo.id, entidadNombre: nombreGasto(costo), valorDespues: { numeroFactura: costo.numeroFactura } });
  costo = await autoAprobar(costo.id);
  const solo = costo.estadoPago === 'APROBADA' && costo.aprobadoPor === APROBADOR_AUTOMATICO;
  // D6c (Fase 4): si ya salió del banco sin factura, con ella queda pagado
  const pagado = await pagarSiYaSalio(prisma, costo.id, { usuario: nombreUsuario(req), ahora: ahoraGT() });
  if (pagado) {
    logDesdeReq(req, { accion: 'PAGAR_GASTO', entidadTipo: 'COSTO', entidadId: costo.id, entidadNombre: nombreGasto(costo), valorDespues: { conciliado: true } });
    return res.json({ costo: pagado, mensaje: 'Factura registrada: el gasto ya había salido del banco y quedó pagado' });
  }
  res.json({ costo, mensaje: solo ? 'Factura registrada y gasto aprobado automáticamente' : 'Factura registrada' });
}));

r.post('/:id/aprobar', requiereCapacidad('aprobar'), ah(async (req, res) => {
  const { id } = await buscarGasto(prisma, req.params.id);
  const costo = await aprobar(prisma, id, nombreUsuario(req));
  logDesdeReq(req, { accion: 'APROBAR_GASTO', entidadTipo: 'COSTO', entidadId: id, entidadNombre: nombreGasto(costo) });
  res.json({ costo, mensaje: `Gasto N.º ${id} aprobado` });
}));

r.post('/:id/rechazar', requiereCapacidad('aprobar'), ah(async (req, res) => {
  const { id } = await buscarGasto(prisma, req.params.id);
  const costo = await rechazar(prisma, id, nombreUsuario(req));
  logDesdeReq(req, { accion: 'RECHAZAR_GASTO', entidadTipo: 'COSTO', entidadId: id, entidadNombre: nombreGasto(costo) });
  res.json({ costo, mensaje: `Gasto N.º ${id} rechazado` });
}));

r.post('/:id/pagar', requiereCapacidad('pagar'), ah(async (req, res) => {
  const costo = await pagar(prisma, req.params.id, ahoraGT());
  logDesdeReq(req, { accion: 'PAGAR_GASTO', entidadTipo: 'COSTO', entidadId: costo.id, entidadNombre: nombreGasto(costo) });
  res.json({ costo, mensaje: 'Pago registrado' });
}));

// ── Comprobantes adjuntos (Cloudflare R2) ──
r.post('/:id/comprobante', upload.array('comprobantes', 20), ah(async (req, res) => {
  if (!r2Disponible()) return res.status(503).json({ error: 'El almacenamiento de archivos (R2) no está configurado' });
  const files = req.files || [];
  if (!files.length) return res.status(400).json({ error: 'No se recibió ningún archivo' });
  const id = Number(req.params.id);
  const c = await prisma.costo.findUnique({ where: { id }, select: { comprobantes: true, eliminado: true } });
  if (!c || c.eliminado) return res.status(404).json({ error: 'Costo no encontrado' });
  const lista = Array.isArray(c.comprobantes) ? [...c.comprobantes] : [];
  for (let i = 0; i < files.length; i++) {
    const fl = files[i];
    const ext = TIPOS_ARCHIVO[fl.mimetype];
    const nombre = fl.originalname || `comprobante.${ext}`;
    // Clave con el nombre saneado (sin caracteres fuera de [a-z0-9._-])
    const seguro = nombre.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').slice(0, 80);
    const clave = `costos/${id}/comprobante-${Date.now()}-${seguro}`;
    await subirArchivo({ buffer: fl.buffer, contentType: fl.mimetype, clave });
    lista.push({ clave, nombre, tam: fl.size });
  }
  await prisma.costo.update({ where: { id }, data: { comprobantes: lista } });
  res.status(201).json({ ok: true, comprobantes: comprobantesMeta(lista) });
}));

r.get('/:id/comprobante/:idx', ah(async (req, res) => {
  const c = await prisma.costo.findUnique({ where: { id: Number(req.params.id) }, select: { comprobantes: true } });
  const a = (Array.isArray(c?.comprobantes) ? c.comprobantes : [])[Number(req.params.idx)];
  if (!a) return res.status(404).json({ error: 'No hay comprobante' });
  if (!r2Disponible()) return res.status(503).json({ error: 'El almacenamiento de archivos (R2) no está configurado' });
  const { body, contentType } = await descargarArchivo(a.clave);
  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Disposition', `inline; filename="${a.nombre}"`);
  body.pipe(res);
}));

r.delete('/:id/comprobante/:idx', ah(async (req, res) => {
  const id = Number(req.params.id);
  const c = await prisma.costo.findUnique({ where: { id }, select: { comprobantes: true } });
  const lista = Array.isArray(c?.comprobantes) ? [...c.comprobantes] : [];
  const [quitado] = lista.splice(Number(req.params.idx), 1);
  await prisma.costo.update({ where: { id }, data: { comprobantes: lista } });
  if (quitado && r2Disponible()) eliminarArchivo(quitado.clave).catch(() => {});
  res.json({ ok: true, comprobantes: comprobantesMeta(lista) });
}));

export default r;
