import { Router } from 'express';
import multer from 'multer';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import {
  r2Disponible, subirArchivo, descargarArchivo, eliminarArchivo,
  parseArchivos, serializeArchivos,
} from '../services/storage.js';
import { logDesdeReq } from '../services/log.js';

const r = Router();

const ETIQUETA = { archivo: 'Factura', comprobante: 'Comprobante' };

const MAX = 10 * 1024 * 1024; // 10 MB por archivo
const TIPOS = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg' };

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX },
  fileFilter: (req, file, cb) => {
    if (TIPOS[file.mimetype]) return cb(null, true);
    cb(Object.assign(new Error('Formato no permitido: usa PDF, PNG o JPG'), { status: 400 }));
  },
});

// 'archivo' = factura PDF; 'comprobante' = comprobante de pago
const CAMPO = { archivo: 'archivoFactura', comprobante: 'archivoComprobante' };

// Metadatos que se exponen al cliente (sin contenido): índice + nombre
const metadatos = (valor) => parseArchivos(valor).map((a, idx) => ({ idx, nombre: a.nombre }));

// Estado del almacenamiento (para la degradación elegante en Configuración)
r.get('/estado', (req, res) => res.json({ disponible: r2Disponible() }));

// Subir uno o varios archivos (se agregan a la lista existente)
function subida(seccion) {
  const campo = CAMPO[seccion];
  return [
    upload.array('archivos', 20),
    ah(async (req, res) => {
      if (!r2Disponible()) {
        return res.status(503).json({ error: 'El almacenamiento de archivos (R2) no está configurado' });
      }
      const archivos = req.files || [];
      if (!archivos.length) return res.status(400).json({ error: 'No se recibió ningún archivo' });

      const id = Number(req.params.id);
      const cuota = await prisma.cuotaPago.findUnique({ where: { id }, select: { [campo]: true } });
      if (!cuota) return res.status(404).json({ error: 'Factura no encontrada' });

      const lista = parseArchivos(cuota[campo]);
      for (let i = 0; i < archivos.length; i++) {
        const f = archivos[i];
        const ext = TIPOS[f.mimetype];
        const clave = `facturas/${id}/${seccion}-${Date.now()}-${i}.${ext}`;
        await subirArchivo({ buffer: f.buffer, contentType: f.mimetype, clave });
        lista.push({ clave, nombre: f.originalname || `archivo.${ext}` });
      }
      await prisma.cuotaPago.update({ where: { id }, data: { [campo]: serializeArchivos(lista) } });
      logDesdeReq(req, { accion: 'SUBIR_ARCHIVO', entidadTipo: 'FACTURA', entidadId: id, entidadNombre: `${ETIQUETA[seccion]} #${id}`, valorDespues: { archivos: archivos.map((f) => f.originalname) } });
      res.status(201).json({ ok: true, archivos: lista.map((a, idx) => ({ idx, nombre: a.nombre })) });
    }),
  ];
}

// Descargar un archivo individual por índice (se sirve desde R2)
function descarga(seccion) {
  const campo = CAMPO[seccion];
  return ah(async (req, res) => {
    const id = Number(req.params.id);
    const idx = Number(req.params.idx);
    const cuota = await prisma.cuotaPago.findUnique({ where: { id }, select: { [campo]: true } });
    const lista = parseArchivos(cuota?.[campo]);
    const archivo = lista[idx];
    if (!archivo) return res.status(404).json({ error: 'No hay archivo' });

    // Compatibilidad: archivos heredados aún en base64 dentro de la BD
    if (archivo.clave.startsWith('data:')) {
      const m = /^data:(.+?);base64,(.*)$/s.exec(archivo.clave);
      res.setHeader('Content-Type', m ? m[1] : 'application/octet-stream');
      return res.send(Buffer.from(m ? m[2] : archivo.clave, 'base64'));
    }
    if (!r2Disponible()) return res.status(503).json({ error: 'El almacenamiento de archivos (R2) no está configurado' });

    // Proxy autenticado desde R2: conserva el JWT y evita problemas de CORS
    const { body, contentType } = await descargarArchivo(archivo.clave);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `inline; filename="${archivo.nombre}"`);
    body.pipe(res);
  });
}

// Quitar un archivo individual por índice
function borrado(seccion) {
  const campo = CAMPO[seccion];
  return ah(async (req, res) => {
    const id = Number(req.params.id);
    const idx = Number(req.params.idx);
    const cuota = await prisma.cuotaPago.findUnique({ where: { id }, select: { [campo]: true } });
    const lista = parseArchivos(cuota?.[campo]);
    const [quitado] = lista.splice(idx, 1);
    await prisma.cuotaPago.update({ where: { id }, data: { [campo]: serializeArchivos(lista) } });
    if (quitado && !quitado.clave.startsWith('data:') && r2Disponible()) {
      eliminarArchivo(quitado.clave).catch(() => {});
    }
    if (quitado) logDesdeReq(req, { accion: 'ELIMINAR_ARCHIVO', entidadTipo: 'FACTURA', entidadId: id, entidadNombre: `${ETIQUETA[seccion]} #${id}`, valorAntes: { archivo: quitado.nombre } });
    res.json({ ok: true, archivos: lista.map((a, i) => ({ idx: i, nombre: a.nombre })) });
  });
}

r.post('/:id/archivo', ...subida('archivo'));
r.post('/:id/comprobante', ...subida('comprobante'));
r.get('/:id/archivo/:idx', descarga('archivo'));
r.get('/:id/comprobante/:idx', descarga('comprobante'));
r.delete('/:id/archivo/:idx', borrado('archivo'));
r.delete('/:id/comprobante/:idx', borrado('comprobante'));

export { metadatos };
export default r;
