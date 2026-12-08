import { prisma } from '../db.js';

export async function obtenerConfig() {
  const filas = await prisma.configuracion.findMany();
  const config = Object.fromEntries(filas.map((f) => [f.clave, f.valor]));
  return {
    tipoCambio: Number(config.tipoCambio || 7.8),
    umbralCaja: Number(config.umbralCaja || 0),
    ...config,
  };
}
