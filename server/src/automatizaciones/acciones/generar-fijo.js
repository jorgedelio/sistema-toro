// Acción a10: crea la cuenta por pagar del mes de un gasto fijo. El
// @@unique([gastoFijoId, mes]) la hace única aunque dos corridas coincidan
// o la del mes esté en la papelera (borrarla = ese mes no se paga): en ese
// caso no hace nada y queda hecho en silencio.
export default async function generarFijo({ db, payload }) {
  if (!payload?.cuenta?.gastoFijoId || !payload.cuenta.mes) return { ok: false, error: 'generar-fijo sin cuenta' };
  try {
    const costo = await db.costo.create({ data: payload.cuenta });
    return { ok: true, costoId: costo.id };
  } catch (e) {
    if (e?.code === 'P2002') return { ok: true, silencioso: true };
    throw e;
  }
}
