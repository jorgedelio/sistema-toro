// Calendario fiscal: IVA estimado, ISR trimestral y cierre contable.
// TORO Backoffice, Fase 5. Cuelga del objeto `reporte` de la matriz.
import { Router } from 'express';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { ahoraGT } from '../automatizaciones/types.js';
import { cargarCalendarioFiscal } from '../services/calendarioFiscal.js';

const r = Router();

r.get('/', ah(async (req, res) => {
  res.json(await cargarCalendarioFiscal(prisma, { ahora: ahoraGT() }));
}));

export default r;
