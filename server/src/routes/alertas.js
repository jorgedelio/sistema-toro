import { Router } from 'express';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { sincronizarBell } from '../automatizaciones/index.js';
import { tieneCapacidad } from '../permisos/capacidades.js';
import { ALERTAS } from '../services/tesoreria.js';

// Las alertas de tesorería (persistentes) solo las ve quien puede resolverlas;
// las resueltas ya no salen en la campana.
const visible = (usuario) => (a) => !a.persistente || tieneCapacidad(usuario, ALERTAS[a.tipo] || 'config');

const r = Router();

// Lista alertas; ?noLeidas=1 devuelve solo las no leídas. Sincroniza antes de listar
// para reflejar el estado actual del sistema (crear nuevas, resolver las que ya no
// aplican). La sincronización es la reconciliación del módulo de automatizaciones:
// las condiciones viven en las reglas (bell()) y respetan su gate activa/inactiva.
r.get('/', ah(async (req, res) => {
  await sincronizarBell();
  const soloNoLeidas = req.query.noLeidas === '1' || req.query.noLeidas === 'true';
  const alertas = await prisma.alerta.findMany({
    where: { resuelta: false, ...(soloNoLeidas ? { leida: false } : {}) },
    orderBy: [{ leida: 'asc' }, { fechaCreacion: 'desc' }],
  });
  res.json(alertas.filter(visible(req.usuario)));
}));

r.patch('/:id/leer', ah(async (req, res) => {
  const alerta = await prisma.alerta.update({
    where: { id: Number(req.params.id) },
    data: { leida: true },
  });
  res.json(alerta);
}));

r.delete('/:id', ah(async (req, res) => {
  const alerta = await prisma.alerta.findUnique({ where: { id: Number(req.params.id) } });
  if (alerta?.persistente) return res.status(409).json({ error: 'Esta alerta no se descarta: resuélvela en Bancos' });
  await prisma.alerta.delete({ where: { id: Number(req.params.id) } });
  res.json({ ok: true });
}));

export default r;
