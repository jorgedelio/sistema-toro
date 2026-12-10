import { Router } from 'express';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { softDelete } from '../utils/softDelete.js';
import { exigirCapacidad } from '../permisos/capacidades.js';
import { normalizarNombre } from '../services/clientes.js';

const r = Router();

// ?tipo=PROVEEDOR|COLABORADOR filtra (pantalla Proveedores vs. Equipo)
r.get('/', ah(async (req, res) => {
  const tipo = ['PROVEEDOR', 'COLABORADOR'].includes(req.query.tipo) ? req.query.tipo : undefined;
  const colaboradores = await prisma.colaborador.findMany({
    where: tipo ? { tipo } : {},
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
      costos: { include: { proyecto: true }, orderBy: { fecha: 'desc' } },
    },
  });
  res.json(persona);
}));

// Solo los campos vigentes en la UI (tarifa/tipoTarifa/moneda quedan históricos).
// NIT, retención ISR y tipo de proveedor vienen del TORO Backoffice.
const texto = (v, max) => {
  if (v === undefined) return undefined;
  const t = String(v ?? '').trim().slice(0, max);
  return t || null;
};
const datosPersona = (b) => ({
  nombre: String(b.nombre ?? '').trim(),
  tipo: b.tipo || 'COLABORADOR',
  rol: b.rol ?? null,
  email: b.email ?? null,
  telefono: b.telefono ?? null,
  nit: texto(b.nit, 20),
  tipoProveedor: texto(b.tipoProveedor, 60),
  retieneIsr: b.retieneIsr === undefined ? undefined : !!b.retieneIsr,
});

// Los proveedores no admiten nombre repetido (sin acentos ni mayúsculas),
// como en el Backoffice. Los colaboradores no se tocan.
async function validarProveedor(datos, exceptoId = null) {
  if (!datos.nombre) throw Object.assign(new Error('El nombre es obligatorio'), { status: 400 });
  if (datos.tipo !== 'PROVEEDOR') return;
  const objetivo = normalizarNombre(datos.nombre);
  const otros = await prisma.colaborador.findMany({ where: { tipo: 'PROVEEDOR', eliminado: false }, select: { id: true, nombre: true } });
  if (otros.some((p) => p.id !== exceptoId && normalizarNombre(p.nombre) === objetivo)) {
    throw Object.assign(new Error('Ya existe un proveedor con ese nombre'), { status: 409 });
  }
}

// La marca de retención ISR afecta lo que se le paga: exige `pagar` al cambiarla.
r.post('/', ah(async (req, res) => {
  const datos = datosPersona(req.body);
  await validarProveedor(datos);
  if (datos.retieneIsr) exigirCapacidad(req.usuario, 'pagar');
  const persona = await prisma.colaborador.create({ data: datos });
  res.status(201).json(persona);
}));

r.put('/:id', ah(async (req, res) => {
  const id = Number(req.params.id);
  const antes = await prisma.colaborador.findFirst({ where: { id, eliminado: false } });
  if (!antes) return res.status(404).json({ error: 'Registro no encontrado' });
  const datos = datosPersona(req.body);
  if (datos.nombre !== antes.nombre || datos.tipo !== antes.tipo) await validarProveedor(datos, id);
  if (datos.retieneIsr !== undefined && datos.retieneIsr !== antes.retieneIsr) exigirCapacidad(req.usuario, 'pagar');
  const persona = await prisma.colaborador.update({
    where: { id },
    data: { ...datos, activo: req.body.activo },
  });
  res.json(persona);
}));

r.delete('/:id', ah(async (req, res) => {
  await softDelete('colaborador', req.params.id, req.usuario);
  res.json({ ok: true });
}));

export default r;
