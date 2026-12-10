// Presupuesto de 3 meses (§1.4).
// TORO Backoffice, Fase 5. Cuelga del objeto `reporte` de la matriz.
import { Router } from 'express';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { ahoraGT } from '../automatizaciones/types.js';
import { cargarPresupuesto } from '../services/presupuesto.js';

const r = Router();

r.get('/', ah(async (req, res) => {
  res.json(await cargarPresupuesto(prisma, { ahora: ahoraGT() }));
}));

export default r;
