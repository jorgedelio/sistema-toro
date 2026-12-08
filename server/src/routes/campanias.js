import { Router } from 'express';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { num, fecha, fechaONull } from '../utils/filtros.js';
import { softDelete } from '../utils/softDelete.js';
import { logDesdeReq, diffCampos } from '../services/log.js';

const r = Router();

const CAMPOS_CAMP = ['nombre', 'pautaId', 'presupuesto', 'moneda', 'leads', 'fechaInicio', 'fechaFin', 'estado'];

const datos = (b) => ({
  nombre: b.nombre,
  pautaId: num(b.pautaId),
  presupuesto: num(b.presupuesto) ?? 0,
  moneda: b.moneda || 'GTQ',
  leads: num(b.leads) ?? 0,
  fechaInicio: fecha(b.fechaInicio) || new Date(),
  fechaFin: fechaONull(b.fechaFin),
  estado: b.estado || 'ACTIVA',
});

r.get('/', ah(async (req, res) => {
  const where = {};
  if (req.query.empresaId) where.pauta = { empresaId: Number(req.query.empresaId) };
  if (req.query.pautaId) where.pautaId = Number(req.query.pautaId);
  if (req.query.estado) where.estado = req.query.estado;
  if (req.query.desde || req.query.hasta) {
    where.fechaInicio = {};
    if (req.query.desde) where.fechaInicio.gte = new Date(req.query.desde);
    if (req.query.hasta) where.fechaInicio.lte = new Date(req.query.hasta);
  }
  const campanias = await prisma.campania.findMany({
    where,
    orderBy: { fechaInicio: 'desc' },
    include: { pauta: { include: { empresa: true } } },
  });
  res.json(campanias);
}));

r.get('/:id', ah(async (req, res) => {
  const campania = await prisma.campania.findUniqueOrThrow({
    where: { id: Number(req.params.id) },
    include: { pauta: { include: { empresa: true } }, costos: { orderBy: { id: 'asc' } } },
  });
  res.json(campania);
}));

r.post('/', ah(async (req, res) => {
  const campania = await prisma.campania.create({ data: datos(req.body) });
  logDesdeReq(req, { accion: 'CREAR', entidadTipo: 'CAMPAÑA', entidadId: campania.id, entidadNombre: campania.nombre });
  res.status(201).json(campania);
}));

r.patch('/:id', ah(async (req, res) => {
  const antes = await prisma.campania.findUnique({ where: { id: Number(req.params.id) } });
  const campania = await prisma.campania.update({ where: { id: Number(req.params.id) }, data: datos(req.body) });
  const diff = diffCampos(antes, campania, CAMPOS_CAMP);
  logDesdeReq(req, { accion: 'EDITAR', entidadTipo: 'CAMPAÑA', entidadId: campania.id, entidadNombre: campania.nombre, valorAntes: diff?.antes, valorDespues: diff?.despues });
  res.json(campania);
}));

r.delete('/:id', ah(async (req, res) => {
  const antes = await prisma.campania.findUnique({ where: { id: Number(req.params.id) } });
  await softDelete('campania', req.params.id, req.usuario);
  logDesdeReq(req, { accion: 'ELIMINAR', entidadTipo: 'CAMPAÑA', entidadId: Number(req.params.id), entidadNombre: antes?.nombre });
  res.json({ ok: true });
}));

// ── Costos de campaña ──
const datosCosto = (b) => ({
  descripcion: b.descripcion || '',
  tipo: b.tipo ?? null,
  monto: num(b.monto) ?? 0,
  moneda: b.moneda || 'GTQ',
  periodicidad: b.periodicidad || 'Única',
});

r.get('/:id/costos', ah(async (req, res) => {
  const costos = await prisma.costoCampania.findMany({ where: { campaniaId: Number(req.params.id) }, orderBy: { id: 'asc' } });
  res.json(costos);
}));

r.post('/:id/costos', ah(async (req, res) => {
  const costo = await prisma.costoCampania.create({ data: { campaniaId: Number(req.params.id), ...datosCosto(req.body) } });
  res.status(201).json(costo);
}));

r.patch('/:id/costos/:cid', ah(async (req, res) => {
  const costo = await prisma.costoCampania.update({ where: { id: Number(req.params.cid) }, data: datosCosto(req.body) });
  res.json(costo);
}));

r.delete('/:id/costos/:cid', ah(async (req, res) => {
  await prisma.costoCampania.delete({ where: { id: Number(req.params.cid) } });
  res.json({ ok: true });
}));

export default r;
