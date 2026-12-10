// Tarjeta empresarial (TORO Backoffice, Fase 4): estados de cuenta mensuales
// subidos a R2 (≤ 15 MB; pdf, csv, xlsx, xls, png, jpg) y marcados Por revisar
// / Revisado. Todo con capacidad `pagar` (Contabilidad y Gerencia): son
// documentos bancarios. La clave de R2 no sale al cliente.
import { Router } from 'express';
import multer from 'multer';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { requiereCapacidad } from '../permisos/capacidades.js';
import { softDelete } from '../utils/softDelete.js';
import { logDesdeReq } from '../services/log.js';
import { r2Disponible, subirArchivo, descargarArchivo } from '../services/storage.js';

const r = Router();
r.use(requiereCapacidad('pagar'));

export const TIPOS_TARJETA = {
  pdf: 'application/pdf', csv: 'text/csv', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};
const MAX_BYTES = 15 * 1024 * 1024;
const error = (status, mensaje) => Object.assign(new Error(mensaje), { status });
const extension = (nombre) => String(nombre || '').toLowerCase().split('.').pop();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES },
  fileFilter: (req, file, cb) => (TIPOS_TARJETA[extension(file.originalname)]
    ? cb(null, true)
    : cb(error(400, 'Formato no permitido: usa PDF, CSV, Excel, PNG o JPG'))),
});
// El límite de tamaño de multer llega como MulterError: se traduce a un 400 con mensaje
const subir = (req, res, next) => upload.single('archivo')(req, res, (e) => {
  if (e?.code === 'LIMIT_FILE_SIZE') return next(error(400, 'El archivo pasa de 15 MB'));
  next(e);
});

const SIN_CLAVE = { id: true, mes: true, nombre: true, tipo: true, tamano: true, nota: true, revisado: true, subidoPor: true, creadoEn: true };

async function buscar(id) {
  const n = Number(id);
  const t = Number.isInteger(n) && n > 0 ? await prisma.estadoCuentaTarjeta.findFirst({ where: { id: n, eliminado: false } }) : null;
  if (!t) throw error(404, 'Estado de cuenta no encontrado');
  return t;
}

r.get('/', ah(async (req, res) => {
  res.json(await prisma.estadoCuentaTarjeta.findMany({
    where: { eliminado: false }, select: SIN_CLAVE, orderBy: [{ mes: 'desc' }, { id: 'desc' }],
  }));
}));

r.post('/', subir, ah(async (req, res) => {
  const mes = String(req.body?.mes || '').slice(0, 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) throw error(400, 'Indica el mes del estado de cuenta.');
  if (!req.file) throw error(400, 'No se recibió ningún archivo');
  if (!r2Disponible()) return res.status(503).json({ error: 'El almacenamiento de archivos (R2) no está configurado' });
  const tipo = extension(req.file.originalname);
  const nombre = String(req.file.originalname).slice(0, 160);
  const clave = `tarjeta/${mes}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${tipo}`;
  await subirArchivo({ buffer: req.file.buffer, contentType: TIPOS_TARJETA[tipo], clave });
  const t = await prisma.estadoCuentaTarjeta.create({
    data: { mes, nombre, clave, tipo, tamano: req.file.size, nota: String(req.body?.nota || '').trim().slice(0, 300) || null, subidoPor: req.usuario?.nombre || 'Usuario' },
    select: SIN_CLAVE,
  });
  logDesdeReq(req, { accion: 'CREAR', entidadTipo: 'TARJETA', entidadId: t.id, entidadNombre: `Estado de cuenta de la tarjeta (${mes})` });
  res.status(201).json({ estado: t, mensaje: 'Estado de cuenta recibido; queda por revisar' });
}));

r.patch('/:id', ah(async (req, res) => {
  const t = await buscar(req.params.id);
  if (typeof req.body?.revisado !== 'boolean') throw error(400, 'Estado inválido.');
  const final = await prisma.estadoCuentaTarjeta.update({ where: { id: t.id }, data: { revisado: req.body.revisado }, select: SIN_CLAVE });
  logDesdeReq(req, { accion: 'EDITAR', entidadTipo: 'TARJETA', entidadId: t.id, entidadNombre: `Tarjeta ${t.mes}: ${final.revisado ? 'Revisado' : 'Por revisar'}` });
  res.json(final);
}));

r.get('/:id/archivo', ah(async (req, res) => {
  const t = await buscar(req.params.id);
  if (!r2Disponible()) return res.status(503).json({ error: 'El almacenamiento de archivos (R2) no está configurado' });
  const { body, contentType } = await descargarArchivo(t.clave);
  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${t.nombre.replace(/["\\\r\n]/g, '')}"`);
  body.pipe(res);
}));

r.delete('/:id', ah(async (req, res) => {
  const t = await buscar(req.params.id);
  await softDelete('estadoCuentaTarjeta', t.id, req.usuario);
  logDesdeReq(req, { accion: 'ELIMINAR', entidadTipo: 'TARJETA', entidadId: t.id, entidadNombre: `Estado de cuenta de la tarjeta (${t.mes})` });
  res.json({ ok: true });
}));

export default r;
