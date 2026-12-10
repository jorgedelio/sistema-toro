// Tablero (D12): los indicadores del Backoffice sobre el Dashboard de siempre.
// TORO Backoffice, Fase 5. Cuelga del objeto `reporte` de la matriz.
import { Router } from 'express';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { ahoraGT } from '../automatizaciones/types.js';
import { cargarTablero } from '../services/dossier.js';

const r = Router();

r.get('/', ah(async (req, res) => {
  res.json(await cargarTablero(prisma, { ahora: ahoraGT() }));
}));

export default r;
