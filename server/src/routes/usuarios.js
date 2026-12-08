import { Router } from 'express';
import multer from 'multer';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { r2Disponible, subirArchivo, descargarArchivo, eliminarArchivo } from '../services/storage.js';

const r = Router();

const MAX = 5 * 1024 * 1024; // 5 MB
const TIPOS = { 'image/png': 'png', 'image/jpeg': 'jpg' };

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX },
  fileFilter: (req, file, cb) => {
    if (TIPOS[file.mimetype]) return cb(null, true);
    cb(Object.assign(new Error('Formato no permitido: usa PNG o JPG'), { status: 400 }));
  },
});

// Un usuario puede gestionar su propia foto; un ADMIN la de cualquiera
function puedeGestionar(req, id) {
  return req.usuario.id === id || req.usuario.rol === 'ADMIN';
}

// Subir/reemplazar foto de perfil (ya recortada cuadrada por el cliente).
// Preferimos R2; si no está configurado, se guarda como data URL (degradación elegante).
r.post('/:id/foto', upload.single('foto'), ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!puedeGestionar(req, id)) return res.status(403).json({ error: 'No autorizado' });
  if (!req.file) return res.status(400).json({ error: 'No se recibió ninguna imagen' });

  const usuario = await prisma.usuario.findUnique({ where: { id }, select: { fotoPerfil: true } });
  if (!usuario) return res.status(404).json({ error: 'Usuario no encontrado' });

  let valor;
  if (r2Disponible()) {
    const ext = TIPOS[req.file.mimetype];
    valor = `usuarios/${id}/perfil-${Date.now()}.${ext}`;
    await subirArchivo({ buffer: req.file.buffer, contentType: req.file.mimetype, clave: valor });
  } else {
    valor = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;
  }

  // Borrar la foto anterior si estaba en R2
  if (usuario.fotoPerfil && !usuario.fotoPerfil.startsWith('data:') && r2Disponible()) {
    eliminarArchivo(usuario.fotoPerfil).catch(() => {});
  }
  await prisma.usuario.update({ where: { id }, data: { fotoPerfil: valor } });
  res.status(201).json({ ok: true });
}));

// Servir la foto (proxy autenticado desde R2, o data URL heredada/local)
r.get('/:id/foto', ah(async (req, res) => {
  const id = Number(req.params.id);
  const usuario = await prisma.usuario.findUnique({ where: { id }, select: { fotoPerfil: true } });
  const valor = usuario?.fotoPerfil;
  if (!valor) return res.status(404).json({ error: 'Sin foto' });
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

// Quitar la foto (vuelve a las iniciales)
r.delete('/:id/foto', ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!puedeGestionar(req, id)) return res.status(403).json({ error: 'No autorizado' });
  const usuario = await prisma.usuario.findUnique({ where: { id }, select: { fotoPerfil: true } });
  if (usuario?.fotoPerfil && !usuario.fotoPerfil.startsWith('data:') && r2Disponible()) {
    eliminarArchivo(usuario.fotoPerfil).catch(() => {});
  }
  await prisma.usuario.update({ where: { id }, data: { fotoPerfil: null } });
  res.json({ ok: true });
}));

export default r;
