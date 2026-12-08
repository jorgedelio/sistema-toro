import { prisma } from '../db.js';

// Marca un registro como eliminado (soft delete) en lugar de borrarlo.
export function softDelete(modelo, id, usuario) {
  return prisma[modelo].update({
    where: { id: Number(id) },
    data: { eliminado: true, fechaEliminacion: new Date(), eliminadoPor: usuario?.nombre || null },
  });
}
