import { Router } from 'express';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { sincronizarBell } from '../automatizaciones/index.js';

const r = Router();

// Lista alertas; ?noLeidas=1 devuelve solo las no leídas. Sincroniza antes de listar
// para reflejar el estado actual del sistema (crear nuevas, resolver las que ya no
// aplican). La sincronización es la reconciliación del módulo de automatizaciones:
// las condiciones viven en las reglas (bell()) y respetan su gate activa/inactiva.
r.get('/', ah(async (req, res) => {
  await sincronizarBell();
  const soloNoLeidas = req.query.noLeidas === '1' || req.query.noLeidas === 'true';
  const alertas = await prisma.alerta.findMany({
    where: soloNoLeidas ? { leida: false } : {},
    orderBy: [{ leida: 'asc' }, { fechaCreacion: 'desc' }],
  });
  res.json(alertas);
}));

r.patch('/:id/leer', ah(async (req, res) => {
  const alerta = await prisma.alerta.update({
    where: { id: Number(req.params.id) },
    data: { leida: true },
  });
  res.json(alerta);
}));

r.delete('/:id', ah(async (req, res) => {
  await prisma.alerta.delete({ where: { id: Number(req.params.id) } });
  res.json({ ok: true });
}));

export default r;
