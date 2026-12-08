import { Router } from 'express';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { num, fecha, fechaONull } from '../utils/filtros.js';

const r = Router();

const incluir = {
  proyecto: { include: { cliente: true, empresa: true } },
  asignaciones: { include: { colaborador: true } },
};

r.get('/unidades', ah(async (req, res) => {
  const where = {};
  if (req.query.empresaId) where.proyecto = { empresaId: Number(req.query.empresaId) };
  if (req.query.proyectoId) where.proyectoId = Number(req.query.proyectoId);
  const unidades = await prisma.unidadProduccion.findMany({
    where,
    orderBy: [{ etapa: 'asc' }, { posicion: 'asc' }],
    include: incluir,
  });
  res.json(unidades);
}));

r.post('/unidades', ah(async (req, res) => {
  const { proyectoId, nombre, etapa, fechaEntrega, notas } = req.body;
  const unidad = await prisma.unidadProduccion.create({
    data: {
      proyectoId: num(proyectoId),
      nombre,
      etapa: etapa || 'GRABACION',
      fechaEntrega: fechaONull(fechaEntrega),
      notas,
    },
    include: incluir,
  });
  res.status(201).json(unidad);
}));

r.put('/unidades/:id', ah(async (req, res) => {
  const { nombre, fechaEntrega, notas, completada } = req.body;
  const unidad = await prisma.unidadProduccion.update({
    where: { id: Number(req.params.id) },
    data: { nombre, fechaEntrega: fechaONull(fechaEntrega), notas, completada },
    include: incluir,
  });
  res.json(unidad);
}));

// Mover en el kanban de producción. Al llegar a PUBLICACION se marca completada.
r.patch('/unidades/:id/mover', ah(async (req, res) => {
  const { etapa, posicion } = req.body;
  const unidad = await prisma.unidadProduccion.update({
    where: { id: Number(req.params.id) },
    data: { etapa, posicion: num(posicion) ?? 0, completada: etapa === 'PUBLICACION' },
    include: incluir,
  });
  res.json(unidad);
}));

r.delete('/unidades/:id', ah(async (req, res) => {
  await prisma.unidadProduccion.delete({ where: { id: Number(req.params.id) } });
  res.json({ ok: true });
}));

// Asignar colaborador a una unidad → genera el costo directo en el proyecto
r.post('/unidades/:id/asignar', ah(async (req, res) => {
  const unidadId = Number(req.params.id);
  const colaboradorId = num(req.body.colaboradorId);
  const unidad = await prisma.unidadProduccion.findUniqueOrThrow({
    where: { id: unidadId },
    include: { proyecto: true },
  });
  const colaborador = await prisma.colaborador.findUniqueOrThrow({ where: { id: colaboradorId } });

  const costo = await prisma.costo.create({
    data: {
      empresaId: unidad.proyecto.empresaId,
      proyectoId: unidad.proyectoId,
      colaboradorId,
      descripcion: `${colaborador.nombre} — ${unidad.nombre} (${unidad.proyecto.nombre})`,
      monto: num(req.body.monto) ?? colaborador.tarifa,
      moneda: colaborador.moneda,
      tipo: 'DIRECTO',
      periodicidad: 'UNICA',
    },
  });
  const asignacion = await prisma.asignacionColaborador.create({
    data: { unidadId, colaboradorId, costoId: costo.id },
    include: { colaborador: true },
  });
  res.status(201).json(asignacion);
}));

r.delete('/asignaciones/:id', ah(async (req, res) => {
  const asignacion = await prisma.asignacionColaborador.delete({ where: { id: Number(req.params.id) } });
  if (asignacion.costoId) {
    await prisma.costo.delete({ where: { id: asignacion.costoId } }).catch(() => {});
  }
  res.json({ ok: true });
}));

// Panel de capacidad: carga activa por colaborador
r.get('/capacidad', ah(async (req, res) => {
  const colaboradores = await prisma.colaborador.findMany({
    where: { activo: true },
    include: {
      asignaciones: {
        where: { unidad: { completada: false } },
        include: { unidad: { include: { proyecto: { include: { cliente: true } } } } },
      },
    },
    orderBy: { nombre: 'asc' },
  });
  res.json(colaboradores.map((c) => ({
    id: c.id,
    nombre: c.nombre,
    rol: c.rol,
    unidadesActivas: c.asignaciones.length,
    detalle: c.asignaciones.map((a) => ({
      unidad: a.unidad.nombre,
      etapa: a.unidad.etapa,
      proyecto: a.unidad.proyecto.nombre,
      cliente: a.unidad.proyecto.cliente.nombre,
      fechaEntrega: a.unidad.fechaEntrega,
    })),
  })));
}));

// Calendario de entregas por cliente
r.get('/entregas', ah(async (req, res) => {
  const where = { fechaEntrega: { not: null } };
  if (req.query.empresaId) where.proyecto = { empresaId: Number(req.query.empresaId) };
  if (req.query.desde) where.fechaEntrega = { ...where.fechaEntrega, gte: new Date(req.query.desde) };
  if (req.query.hasta) where.fechaEntrega = { ...where.fechaEntrega, lte: new Date(req.query.hasta) };
  const unidades = await prisma.unidadProduccion.findMany({
    where,
    orderBy: { fechaEntrega: 'asc' },
    include: incluir,
  });
  res.json(unidades);
}));

export default r;
