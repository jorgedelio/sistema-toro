// Ingresos por cliente.
// TORO Backoffice, Fase 5. Cuelga del objeto `reporte` de la matriz.
import { Router } from 'express';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { ahoraGT } from '../automatizaciones/types.js';
import { cargarIngresosPorCliente } from '../services/ingresosCliente.js';

const r = Router();

r.get('/', ah(async (req, res) => {
  res.json(await cargarIngresosPorCliente(prisma, { ahora: ahoraGT() }));
}));

export default r;
