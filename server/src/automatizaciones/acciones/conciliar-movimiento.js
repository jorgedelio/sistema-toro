// Acción a7: concilia un movimiento bancario NUEVO (services/tesoreria.js).
// Si otra corrida ya lo tomó (dejó de estar nuevo), queda hecho en silencio.
import { conciliarMovimiento } from '../../services/tesoreria.js';

export default async function conciliarMovimientoAccion({ db, ahora, payload }) {
  const id = Number(payload?.movimientoId);
  if (!Number.isInteger(id)) return { ok: false, error: 'conciliar-movimiento sin movimientoId' };
  const r = await conciliarMovimiento(db, id, { ahora });
  return r ? { ok: true, resultado: r.resultado, detalle: r.detalle } : { ok: true, silencioso: true };
}
