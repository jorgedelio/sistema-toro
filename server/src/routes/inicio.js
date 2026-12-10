// Inicio «dossier» (TORO Backoffice, Fase 5). El contenido cambia por rol:
// frase, cifras y clientes con saldo solo para quien cobra y no tiene
// restricción financiera; a todos, sus entregas de producción. Los pendientes
// y la agenda vienen de /api/pendientes (ya filtrados por capacidad).
import { Router } from 'express';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { tieneCapacidad } from '../permisos/capacidades.js';
import { ahoraGT } from '../automatizaciones/types.js';
import { cargarDossier } from '../services/dossier.js';

const r = Router();

r.get('/', ah(async (req, res) => {
  const verMontos = tieneCapacidad(req.usuario, 'cobrar') && !req.permisos?.restriccionFinanciera;
  const dossier = await cargarDossier(prisma, { ahora: ahoraGT(), verMontos });
  res.json({ ...dossier, verMontos, nombre: String(req.usuario?.nombre || '').split(' ')[0] });
}));

export default r;
