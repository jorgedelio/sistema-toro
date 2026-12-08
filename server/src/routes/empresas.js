import { Router } from 'express';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { softDelete } from '../utils/softDelete.js';

const r = Router();

r.get('/', ah(async (req, res) => {
  const empresas = await prisma.empresa.findMany({
    orderBy: { id: 'asc' },
    include: { _count: { select: { clientes: true, proyectos: true } } },
  });
  res.json(empresas);
}));

r.post('/', ah(async (req, res) => {
  const { nombre, monedaBase, nit, regimenFiscal, direccion, notas } = req.body;
  const empresa = await prisma.empresa.create({ data: { nombre, monedaBase, nit, regimenFiscal, direccion, notas } });
  res.status(201).json(empresa);
}));

r.put('/:id', ah(async (req, res) => {
  const { nombre, monedaBase, nit, regimenFiscal, direccion, notas, activa } = req.body;
  const empresa = await prisma.empresa.update({
    where: { id: Number(req.params.id) },
    data: { nombre, monedaBase, nit, regimenFiscal, direccion, notas, activa },
  });
  res.json(empresa);
}));

// Cambiar estado activa/inactiva
r.patch('/:id/activa', ah(async (req, res) => {
  const empresa = await prisma.empresa.update({
    where: { id: Number(req.params.id) },
    data: { activa: !!req.body.activa },
  });
  res.json(empresa);
}));

r.delete('/:id', ah(async (req, res) => {
  await softDelete('empresa', req.params.id, req.usuario);
  res.json({ ok: true });
}));

export default r;
