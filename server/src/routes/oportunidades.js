import { Router } from 'express';
import multer from 'multer';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { softDelete } from '../utils/softDelete.js';
import { filtroEmpresa, num, fecha, fechaONull } from '../utils/filtros.js';
import { alMoverOportunidad } from '../services/automatizaciones.js';
import { r2Disponible, subirArchivo, descargarArchivo, eliminarArchivo } from '../services/storage.js';
import { logDesdeReq } from '../services/log.js';

const r = Router();

const incluir = {
  cliente: true,
  empresa: true,
  responsable: { select: { id: true, nombre: true } },
  cotizaciones: { orderBy: { fecha: 'desc' }, include: { lineas: true } },
  proyectos: { select: { id: true, nombre: true } },
  contactos: { include: { contacto: { select: { id: true, nombre: true, estado: true, correo: true } } } },
};

// No exponer las claves R2 al cliente: solo metadatos (índice, nombre, tamaño)
const archivosMeta = (arr) => (Array.isArray(arr) ? arr : []).map((a, idx) => ({ idx, nombre: a.nombre, tam: a.tam }));
const conMeta = (o) => (o ? { ...o, archivos: archivosMeta(o.archivos) } : o);

const ETAPA_NOMBRE = {
  CONTACTO_ESTABLECIDO: 'Contacto establecido', REUNION_AGENDADA: 'Reunión agendada',
  HACIENDO_COTIZACION: 'Haciendo cotización', COTIZACION_ENVIADA: 'Cotización enviada',
  NEGOCIO_COMENZADO: 'Negocio comenzado', CIERRE_GANADO: 'Cierre ganado', CIERRE_PERDIDO: 'Cierre perdido',
};
async function registrarActividad(oportunidadId, tipo, descripcion, usuario) {
  try {
    await prisma.actividadOportunidad.create({
      data: { oportunidadId, tipo, descripcion, autorId: usuario?.id ?? null, autorNombre: usuario?.nombre || 'Sistema' },
    });
  } catch { /* el registro de actividad no debe romper la operación principal */ }
}

const MAX_ARCHIVO = 10 * 1024 * 1024;
const TIPOS_ARCHIVO = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg' };
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_ARCHIVO },
  fileFilter: (req, file, cb) => (TIPOS_ARCHIVO[file.mimetype] ? cb(null, true) : cb(Object.assign(new Error('Formato no permitido: usa PDF, PNG o JPG'), { status: 400 }))),
});
const TIPOS_ACT = ['LLAMADA', 'REUNION', 'CORREO', 'WHATSAPP', 'OTRO', 'SISTEMA'];

r.get('/', ah(async (req, res) => {
  const oportunidades = await prisma.oportunidad.findMany({
    where: filtroEmpresa(req),
    orderBy: [{ etapa: 'asc' }, { posicion: 'asc' }],
    include: incluir,
  });
  // Indicadores para las tarjetas: última actividad y nº de notas (en consultas agregadas)
  const ids = oportunidades.map((o) => o.id);
  const [acts, notas] = await Promise.all([
    ids.length ? prisma.actividadOportunidad.findMany({ where: { oportunidadId: { in: ids } }, select: { oportunidadId: true, fecha: true } }) : [],
    ids.length ? prisma.nota.groupBy({ by: ['entidadId'], where: { entidadTipo: 'OPORTUNIDAD', entidadId: { in: ids } }, _count: { _all: true } }) : [],
  ]);
  const ultima = {};
  for (const a of acts) { const t = +new Date(a.fecha); if (!ultima[a.oportunidadId] || t > ultima[a.oportunidadId]) ultima[a.oportunidadId] = t; }
  const numNotas = {};
  for (const n of notas) numNotas[n.entidadId] = n._count._all;
  res.json(oportunidades.map((o) => ({
    ...conMeta(o),
    ultimaActividad: ultima[o.id] ? new Date(ultima[o.id]).toISOString() : null,
    numNotas: numNotas[o.id] || 0,
  })));
}));

// Lista de reactivación: negocios perdidos marcados para retomar
r.get('/reactivacion', ah(async (req, res) => {
  const lista = await prisma.oportunidad.findMany({
    where: { enReactivacion: true, ...filtroEmpresa(req) },
    orderBy: { fechaCierre: 'desc' },
    include: { cliente: true, empresa: true },
  });
  res.json(lista);
}));

r.post('/', ah(async (req, res) => {
  const { empresaId, clienteId, responsableId, nombre, tipo, valorEstimado, moneda,
          probabilidad, fechaCierreEstimada, notas, descripcion } = req.body;
  const max = await prisma.oportunidad.aggregate({
    where: { etapa: 'CONTACTO_ESTABLECIDO' },
    _max: { posicion: true },
  });
  const oportunidad = await prisma.oportunidad.create({
    data: {
      empresaId: num(empresaId),
      clienteId: num(clienteId),
      responsableId: num(responsableId) || null,
      nombre,
      tipo,
      valorEstimado: num(valorEstimado) ?? 0,
      moneda,
      probabilidad: num(probabilidad) ?? 50,
      fechaCierreEstimada: fechaONull(fechaCierreEstimada),
      notas,
      descripcion: descripcion ?? null,
      posicion: (max._max.posicion ?? -1) + 1,
    },
    include: incluir,
  });
  await registrarActividad(oportunidad.id, 'SISTEMA', 'Oportunidad creada', req.usuario);
  res.status(201).json(conMeta(oportunidad));
}));

r.put('/:id', ah(async (req, res) => {
  const { empresaId, clienteId, responsableId, nombre, tipo, valorEstimado, moneda,
          probabilidad, fechaCierreEstimada, notas, descripcion, enReactivacion } = req.body;
  const oportunidad = await prisma.oportunidad.update({
    where: { id: Number(req.params.id) },
    data: {
      empresaId: num(empresaId),
      clienteId: num(clienteId),
      responsableId: num(responsableId) || null,
      nombre,
      tipo,
      valorEstimado: num(valorEstimado),
      moneda,
      probabilidad: num(probabilidad),
      fechaCierreEstimada: fechaONull(fechaCierreEstimada),
      notas,
      descripcion: descripcion !== undefined ? descripcion : undefined,
      enReactivacion,
    },
    include: incluir,
  });
  res.json(conMeta(oportunidad));
}));

// Mover tarjeta en el kanban: cambia etapa/posición y dispara automatizaciones
r.patch('/:id/mover', ah(async (req, res) => {
  const id = Number(req.params.id);
  const { etapa, posicion, motivoPerdida } = req.body;
  const previa = await prisma.oportunidad.findUniqueOrThrow({ where: { id } });

  const cambioEtapa = previa.etapa !== etapa;
  const oportunidad = await prisma.oportunidad.update({
    where: { id },
    data: { etapa, posicion: num(posicion) ?? 0, ...(cambioEtapa ? { fechaEtapa: new Date() } : {}) },
  });

  let automatizacion = { ofrecerCotizacion: false, proyectoCreado: null };
  if (cambioEtapa) {
    automatizacion = await alMoverOportunidad(oportunidad, etapa, { motivoPerdida });
    await registrarActividad(id, 'SISTEMA', `Movida a etapa ${ETAPA_NOMBRE[etapa] || etapa}`, req.usuario);
    logDesdeReq(req, {
      accion: 'CAMBIAR_ETAPA', entidadTipo: 'OPORTUNIDAD', entidadId: id, entidadNombre: oportunidad.nombre,
      valorAntes: { etapa: ETAPA_NOMBRE[previa.etapa] || previa.etapa },
      valorDespues: { etapa: ETAPA_NOMBRE[etapa] || etapa },
    });
  }

  const actualizada = await prisma.oportunidad.findUnique({ where: { id }, include: incluir });
  res.json({ oportunidad: conMeta(actualizada), ...automatizacion });
}));

r.delete('/:id', ah(async (req, res) => {
  await softDelete('oportunidad', req.params.id, req.usuario);
  res.json({ ok: true });
}));

// ── Actividades (registro cronológico de interacciones) ──
r.get('/:id/actividades', ah(async (req, res) => {
  const acts = await prisma.actividadOportunidad.findMany({
    where: { oportunidadId: Number(req.params.id) },
    orderBy: { fecha: 'desc' },
  });
  res.json(acts);
}));

r.post('/:id/actividades', ah(async (req, res) => {
  const desc = String(req.body.descripcion || '').trim();
  if (!desc) return res.status(400).json({ error: 'La descripción no puede estar vacía' });
  const tipo = TIPOS_ACT.includes(req.body.tipo) && req.body.tipo !== 'SISTEMA' ? req.body.tipo : 'OTRO';
  const act = await prisma.actividadOportunidad.create({
    data: {
      oportunidadId: Number(req.params.id),
      tipo,
      descripcion: desc.slice(0, 2000),
      fecha: fecha(req.body.fecha) || new Date(),
      autorId: req.usuario.id,
      autorNombre: req.usuario.nombre,
    },
  });
  res.status(201).json(act);
}));

r.delete('/:id/actividades/:actId', ah(async (req, res) => {
  await prisma.actividadOportunidad.update({ where: { id: Number(req.params.actId) }, data: { eliminado: true } });
  res.json({ ok: true });
}));

// ── Archivos adjuntos (Cloudflare R2) ──
r.post('/:id/archivo', upload.array('archivos', 20), ah(async (req, res) => {
  if (!r2Disponible()) return res.status(503).json({ error: 'El almacenamiento de archivos (R2) no está configurado' });
  const files = req.files || [];
  if (!files.length) return res.status(400).json({ error: 'No se recibió ningún archivo' });
  const id = Number(req.params.id);
  const o = await prisma.oportunidad.findUnique({ where: { id }, select: { archivos: true } });
  if (!o) return res.status(404).json({ error: 'Oportunidad no encontrada' });
  const lista = Array.isArray(o.archivos) ? [...o.archivos] : [];
  for (let i = 0; i < files.length; i++) {
    const fl = files[i];
    const ext = TIPOS_ARCHIVO[fl.mimetype];
    const clave = `oportunidades/${id}/${Date.now()}-${i}.${ext}`;
    await subirArchivo({ buffer: fl.buffer, contentType: fl.mimetype, clave });
    lista.push({ clave, nombre: fl.originalname || `archivo.${ext}`, tam: fl.size });
  }
  await prisma.oportunidad.update({ where: { id }, data: { archivos: lista } });
  res.status(201).json({ ok: true, archivos: archivosMeta(lista) });
}));

r.get('/:id/archivo/:idx', ah(async (req, res) => {
  const o = await prisma.oportunidad.findUnique({ where: { id: Number(req.params.id) }, select: { archivos: true } });
  const a = (Array.isArray(o?.archivos) ? o.archivos : [])[Number(req.params.idx)];
  if (!a) return res.status(404).json({ error: 'No hay archivo' });
  if (!r2Disponible()) return res.status(503).json({ error: 'El almacenamiento de archivos (R2) no está configurado' });
  const { body, contentType } = await descargarArchivo(a.clave);
  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Disposition', `inline; filename="${a.nombre}"`);
  body.pipe(res);
}));

r.delete('/:id/archivo/:idx', ah(async (req, res) => {
  const id = Number(req.params.id);
  const o = await prisma.oportunidad.findUnique({ where: { id }, select: { archivos: true } });
  const lista = Array.isArray(o?.archivos) ? [...o.archivos] : [];
  const [quitado] = lista.splice(Number(req.params.idx), 1);
  await prisma.oportunidad.update({ where: { id }, data: { archivos: lista } });
  if (quitado && r2Disponible()) eliminarArchivo(quitado.clave).catch(() => {});
  res.json({ ok: true, archivos: archivosMeta(lista) });
}));

// ── Contactos asociados (N:M con Contacto) ──
r.post('/:id/contactos', ah(async (req, res) => {
  const oportunidadId = Number(req.params.id);
  const contactoId = String(req.body.contactoId || '');
  if (!contactoId) return res.status(400).json({ error: 'Falta contactoId' });
  await prisma.contactoOportunidad.upsert({
    where: { contactoId_oportunidadId: { contactoId, oportunidadId } },
    create: { contactoId, oportunidadId },
    update: {},
  });
  const contactos = await prisma.contactoOportunidad.findMany({
    where: { oportunidadId },
    include: { contacto: { select: { id: true, nombre: true, estado: true, correo: true } } },
  });
  res.status(201).json(contactos);
}));

r.delete('/:id/contactos/:contactoId', ah(async (req, res) => {
  await prisma.contactoOportunidad.deleteMany({
    where: { oportunidadId: Number(req.params.id), contactoId: req.params.contactoId },
  });
  res.json({ ok: true });
}));

export default r;
