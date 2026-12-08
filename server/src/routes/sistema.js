import { Router } from 'express';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { verificarBackup } from '../services/backup.js';

const r = Router();

const railwayConfigurado = () => Boolean(process.env.RAILWAY_TOKEN && process.env.RAILWAY_PROJECT_ID);

// Bitácora de verificaciones de backup: últimos 30 registros (más reciente primero).
r.get('/backups', ah(async (req, res) => {
  const registros = await prisma.registroBackup.findMany({ orderBy: { fecha: 'desc' }, take: 30 });
  res.json({ registros, railwayConfigurado: railwayConfigurado() });
}));

// Verifica el backup ahora mismo y devuelve el resultado + la bitácora actualizada.
r.get('/backups/verificar', ah(async (req, res) => {
  const registro = await verificarBackup();
  const registros = await prisma.registroBackup.findMany({ orderBy: { fecha: 'desc' }, take: 30 });
  res.json({ registro, registros, railwayConfigurado: railwayConfigurado() });
}));

export default r;
