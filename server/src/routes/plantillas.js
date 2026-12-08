import { Router } from 'express';
import multer from 'multer';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { num } from '../utils/filtros.js';
import { r2Disponible, subirArchivo, descargarArchivo, eliminarArchivo } from '../services/storage.js';

const r = Router();

const MAX = 5 * 1024 * 1024; // 5 MB
const TIPOS = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/svg+xml': 'svg' };
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX },
  fileFilter: (req, file, cb) => {
    if (TIPOS[file.mimetype]) return cb(null, true);
    cb(Object.assign(new Error('Formato no permitido: usa PNG, JPG o SVG'), { status: 400 }));
  },
});

// Campos editables de una plantilla (saneados desde el body)
function datosDesdeBody(b) {
  return {
    nombre: b.nombre,
    empresaEmisoraId: num(b.empresaEmisoraId) || null,
    colorPrimario: b.colorPrimario || '#ff6410',
    colorPrimario2: b.colorPrimario2 || '#c2410c',
    colorSecundario: b.colorSecundario || '#1f2937',
    colorSecundario2: b.colorSecundario2 || '#0a0a0a',
    colorAcento: b.colorAcento || '#22c55e',
    colorAcento2: b.colorAcento2 || '#15803d',
    textoTerminos: b.textoTerminos ?? null,
    bancoNombre: b.bancoNombre ?? null,
    bancoCuentaNombre: b.bancoCuentaNombre ?? null,
    bancoCuentaNumero: b.bancoCuentaNumero ?? null,
    bancoMoneda: b.bancoMoneda ?? null,
    contactoTelefono: b.contactoTelefono ?? null,
    contactoEmail: b.contactoEmail ?? null,
    contactoWeb: b.contactoWeb ?? null,
    porDefecto: !!b.porDefecto,
  };
}

// Solo una plantilla puede ser la predeterminada
async function desmarcarOtrasPorDefecto(exceptoId) {
  await prisma.plantillaCotizacion.updateMany({
    where: { porDefecto: true, ...(exceptoId ? { id: { not: exceptoId } } : {}) },
    data: { porDefecto: false },
  });
}

r.get('/', ah(async (req, res) => {
  const plantillas = await prisma.plantillaCotizacion.findMany({
    include: { empresaEmisora: true },
    orderBy: [{ porDefecto: 'desc' }, { creadaEn: 'asc' }],
  });
  res.json(plantillas);
}));

r.get('/:id', ah(async (req, res) => {
  const plantilla = await prisma.plantillaCotizacion.findUniqueOrThrow({
    where: { id: Number(req.params.id) },
    include: { empresaEmisora: true },
  });
  res.json(plantilla);
}));

r.post('/', ah(async (req, res) => {
  const datos = datosDesdeBody(req.body);
  const plantilla = await prisma.plantillaCotizacion.create({ data: datos });
  if (datos.porDefecto) await desmarcarOtrasPorDefecto(plantilla.id);
  res.status(201).json(plantilla);
}));

r.put('/:id', ah(async (req, res) => {
  const id = Number(req.params.id);
  const datos = datosDesdeBody(req.body);
  const plantilla = await prisma.plantillaCotizacion.update({ where: { id }, data: datos });
  if (datos.porDefecto) await desmarcarOtrasPorDefecto(id);
  res.json(plantilla);
}));

// Duplicar: copia todos los campos (sin el logo ni la marca de predeterminada)
r.post('/:id/duplicar', ah(async (req, res) => {
  const orig = await prisma.plantillaCotizacion.findUniqueOrThrow({ where: { id: Number(req.params.id) } });
  const { id, creadaEn, logoUrl, porDefecto, ...resto } = orig;
  const copia = await prisma.plantillaCotizacion.create({
    data: { ...resto, nombre: `${orig.nombre} (copia)`, porDefecto: false },
  });
  res.status(201).json(copia);
}));

r.delete('/:id', ah(async (req, res) => {
  const id = Number(req.params.id);
  const plantilla = await prisma.plantillaCotizacion.findUnique({ where: { id }, select: { logoUrl: true } });
  if (plantilla?.logoUrl && !plantilla.logoUrl.startsWith('data:') && r2Disponible()) {
    eliminarArchivo(plantilla.logoUrl).catch(() => {});
  }
  // Las cotizaciones que la usaban quedan con plantillaId = null (relación opcional)
  await prisma.cotizacion.updateMany({ where: { plantillaId: id }, data: { plantillaId: null } });
  await prisma.plantillaCotizacion.delete({ where: { id } });
  res.json({ ok: true });
}));

// Subir/reemplazar logo de la plantilla (R2 o data URL como respaldo)
r.post('/:id/logo', upload.single('logo'), ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!req.file) return res.status(400).json({ error: 'No se recibió ninguna imagen' });
  const plantilla = await prisma.plantillaCotizacion.findUnique({ where: { id }, select: { logoUrl: true } });
  if (!plantilla) return res.status(404).json({ error: 'Plantilla no encontrada' });

  let valor;
  if (r2Disponible()) {
    const ext = TIPOS[req.file.mimetype];
    valor = `plantillas/${id}/logo-${Date.now()}.${ext}`;
    await subirArchivo({ buffer: req.file.buffer, contentType: req.file.mimetype, clave: valor });
  } else {
    valor = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;
  }
  if (plantilla.logoUrl && !plantilla.logoUrl.startsWith('data:') && r2Disponible()) {
    eliminarArchivo(plantilla.logoUrl).catch(() => {});
  }
  await prisma.plantillaCotizacion.update({ where: { id }, data: { logoUrl: valor } });
  res.status(201).json({ ok: true });
}));

// Servir el logo (proxy autenticado desde R2 o data URL heredada)
r.get('/:id/logo', ah(async (req, res) => {
  const plantilla = await prisma.plantillaCotizacion.findUnique({ where: { id: Number(req.params.id) }, select: { logoUrl: true } });
  const valor = plantilla?.logoUrl;
  if (!valor) return res.status(404).json({ error: 'Sin logo' });
  res.setHeader('Cache-Control', 'private, max-age=60');
  if (valor.startsWith('data:')) {
    const m = /^data:(.+?);base64,(.*)$/s.exec(valor);
    res.setHeader('Content-Type', m ? m[1] : 'application/octet-stream');
    return res.send(Buffer.from(m ? m[2] : '', 'base64'));
  }
  if (!r2Disponible()) return res.status(503).json({ error: 'El almacenamiento de archivos (R2) no está configurado' });
  const { body, contentType } = await descargarArchivo(valor);
  res.setHeader('Content-Type', contentType);
  body.pipe(res);
}));

r.delete('/:id/logo', ah(async (req, res) => {
  const id = Number(req.params.id);
  const plantilla = await prisma.plantillaCotizacion.findUnique({ where: { id }, select: { logoUrl: true } });
  if (plantilla?.logoUrl && !plantilla.logoUrl.startsWith('data:') && r2Disponible()) {
    eliminarArchivo(plantilla.logoUrl).catch(() => {});
  }
  await prisma.plantillaCotizacion.update({ where: { id }, data: { logoUrl: null } });
  res.json({ ok: true });
}));

export default r;
