// Acción a6: aprueba el gasto solo si sigue «Por aprobar», con factura y con
// el mismo monto que evaluó la regla. Si alguien se adelantó (lo aprobó,
// rechazó o cambió el monto), no hace nada y queda hecho en silencio.
import { APROBADOR_AUTOMATICO } from '../../services/cuentasPagar.js';

export default async function aprobarGasto({ db, payload }) {
  const id = Number(payload?.costoId);
  if (!Number.isInteger(id)) return { ok: false, error: 'aprobar-gasto sin costoId' };
  const { count } = await db.costo.updateMany({
    where: {
      id, eliminado: false, estadoPago: 'POR_APROBAR', numeroFactura: { not: null },
      monto: String(payload.monto), moneda: payload.moneda,
    },
    data: { estadoPago: 'APROBADA', aprobadoPor: APROBADOR_AUTOMATICO },
  });
  return { ok: true, silencioso: count === 0 };
}
