import { Router } from 'express';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { softDelete } from '../utils/softDelete.js';

const r = Router();

r.get('/', ah(async (req, res) => {
  const colaboradores = await prisma.colaborador.findMany({
    orderBy: { nombre: 'asc' },
    include: { _count: { select: { asignaciones: true, costos: true } } },
  });
  res.json(colaboradores);
}));

// Detalle de una persona con sus costos directos asignados
r.get('/:id', ah(async (req, res) => {
  const persona = await prisma.colaborador.findUniqueOrThrow({
    where: { id: Number(req.params.id) },
    include: {
      costos: { include: { proyecto: true, empresa: true }, orderBy: { fecha: 'desc' } },
    },
  });
  res.json(persona);
}));

// Solo los campos vigentes en la UI (tarifa/tipoTarifa/moneda quedan históricos)
const datosPersona = (b) => ({
  nombre: b.nombre,
  tipo: b.tipo || 'COLABORADOR',
  rol: b.rol ?? null,
  email: b.email ?? null,
  telefono: b.telefono ?? null,
});

r.post('/', ah(async (req, res) => {
  const persona = await prisma.colaborador.create({ data: datosPersona(req.body) });
  res.status(201).json(persona);
}));

r.put('/:id', ah(async (req, res) => {
  const persona = await prisma.colaborador.update({
    where: { id: Number(req.params.id) },
    data: { ...datosPersona(req.body), activo: req.body.activo },
  });
  res.json(persona);
}));

r.delete('/:id', ah(async (req, res) => {
  await softDelete('colaborador', req.params.id, req.usuario);
  res.json({ ok: true });
}));

export default r;
