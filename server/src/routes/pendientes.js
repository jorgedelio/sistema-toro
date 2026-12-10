// Bandeja de pendientes (TORO Backoffice, Fase 2C). Cada ítem lleva la
// capacidad que pide su acción; a cada quien le llegan solo los que puede
// resolver (un EJECUTIVO no ve cobros), y el contador del menú cuenta esos.
import { Router } from 'express';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { tieneCapacidad } from '../permisos/capacidades.js';
import { ahoraGT } from '../automatizaciones/types.js';
import { obtenerFinanzas } from '../services/config.js';
import { cargarPendientes, PRIORIDADES } from '../services/pendientes.js';

const r = Router();

r.get('/', ah(async (req, res) => {
  const [finanzas, tipoCambio] = await Promise.all([
    obtenerFinanzas(),
    prisma.configuracion.findUnique({ where: { clave: 'tipoCambio' } }),
  ]);
  const { items, agenda } = await cargarPendientes(prisma, {
    ahora: ahoraGT(), finanzas, tipoCambioConfigurado: !!Number(tipoCambio?.valor),
  });
  const suyos = items.filter((i) => tieneCapacidad(req.usuario, i.accion.capacidad));
  const porPrioridad = Object.fromEntries(PRIORIDADES.map((p) => [p, suyos.filter((i) => i.prioridad === p).length]));
  // La agenda son montos por cobrar: solo para quien cobra (esta ruta no pasa
  // por limpiarFinanciero, así que se recorta acá).
  res.json({ total: suyos.length, porPrioridad, items: suyos, agenda: tieneCapacidad(req.usuario, 'cobrar') ? agenda : [] });
}));

export default r;
