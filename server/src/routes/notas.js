import { Router } from 'express';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { num } from '../utils/filtros.js';

const r = Router();

const TIPOS = ['PROYECTO', 'CLIENTE', 'FACTURA', 'COTIZACION', 'OPORTUNIDAD'];
const MAX = 2000;

// Lista las notas de una entidad: fijadas primero, luego por fecha descendente.
r.get('/', ah(async (req, res) => {
  const entidadTipo = String(req.query.entidadTipo || '');
  const entidadId = num(req.query.entidadId);
  if (!TIPOS.includes(entidadTipo) || !entidadId) return res.json([]);
  const notas = await prisma.nota.findMany({
    where: { entidadTipo, entidadId },
    orderBy: [{ fijada: 'desc' }, { creadoEn: 'desc' }],
  });
  res.json(notas);
}));

r.post('/', ah(async (req, res) => {
  const { contenido, entidadTipo, entidadId } = req.body;
  if (!TIPOS.includes(entidadTipo) || !num(entidadId)) return res.status(400).json({ error: 'Entidad inválida' });
  const texto = String(contenido || '').trim().slice(0, MAX);
  if (!texto) return res.status(400).json({ error: 'La nota no puede estar vacía' });
  const nota = await prisma.nota.create({
    data: {
      contenido: texto,
      autorId: req.usuario.id,
      autorNombre: req.usuario.nombre,
      entidadTipo,
      entidadId: num(entidadId),
    },
  });
  res.status(201).json(nota);
}));

r.patch('/:id', ah(async (req, res) => {
  const id = Number(req.params.id);
  const nota = await prisma.nota.findUniqueOrThrow({ where: { id } });
  const data = {};
  if (req.body.contenido !== undefined) {
    // Solo el autor o un Admin puede editar el contenido
    if (nota.autorId !== req.usuario.id && req.usuario.rol !== 'ADMIN') {
      return res.status(403).json({ error: 'Solo el autor o un administrador puede editar esta nota' });
    }
    const texto = String(req.body.contenido || '').trim().slice(0, MAX);
    if (!texto) return res.status(400).json({ error: 'La nota no puede estar vacía' });
    data.contenido = texto;
    data.editadoEn = new Date();
  }
  if (req.body.fijada !== undefined) data.fijada = !!req.body.fijada;
  const actualizada = await prisma.nota.update({ where: { id }, data });
  res.json(actualizada);
}));

r.delete('/:id', ah(async (req, res) => {
  const id = Number(req.params.id);
  const nota = await prisma.nota.findUniqueOrThrow({ where: { id } });
  if (nota.autorId !== req.usuario.id && req.usuario.rol !== 'ADMIN') {
    return res.status(403).json({ error: 'Solo el autor o un administrador puede eliminar esta nota' });
  }
  await prisma.nota.update({ where: { id }, data: { eliminado: true } });
  res.json({ ok: true });
}));

export default r;
