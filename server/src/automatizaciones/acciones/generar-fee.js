// Acción de la regla fee-recurrente: crea la cuenta del mes de un fee y adelanta
// su próximo cobro (en una transacción), o retira las cuotas pregeneradas (D1).
import { ORIGEN_FEE, ELIMINADO_POR_FEES, soloDia } from '../../services/fees.js';

export default async function generarFee({ db, payload }) {
  if (payload.tipo === 'retirar') {
    const { count } = await db.cuotaPago.updateMany({
      // Se repite el filtro de cobros: no se retira una cuota que recibió un cobro entre evaluar y ejecutar
      where: { id: { in: payload.ids }, eliminado: false, cobros: { none: { eliminado: false } } },
      data: { eliminado: true, fechaEliminacion: new Date(), eliminadoPor: ELIMINADO_POR_FEES },
    });
    return { ok: true, silencioso: count === 0 };
  }

  return db.$transaction(async (tx) => {
    const fee = await tx.proyecto.findFirst({ where: { id: payload.proyectoId, eliminado: false } });
    if (!fee || fee.estado !== 'ACTIVO') return { ok: false, error: 'El fee ya no está activo' };
    // El próximo cobro cambió desde que se evaluó: si ya pasó este mes, otro
    // proceso lo generó (hecho); si quedó antes, falta un mes anterior, y marcar
    // este como hecho lo saltaría para siempre: falla y se reintenta.
    if (fee.proximoCobro) {
      const guardado = soloDia(fee.proximoCobro).getTime();
      const esperado = new Date(payload.fechaEmision).getTime();
      if (guardado > esperado) return { ok: true, silencioso: true };
      if (guardado < esperado) return { ok: false, error: 'Falta generar un mes anterior de este fee' };
    }
    const datos = {
      descripcion: payload.descripcion, monto: payload.monto, moneda: payload.moneda,
      fechaEmision: new Date(payload.fechaEmision), fechaEnvio: new Date(payload.fechaEmision),
      fechaVencimiento: new Date(payload.fechaVencimiento),
      sinFactura: payload.sinFactura, reembolso: payload.reembolso, origen: ORIGEN_FEE,
    };
    // La cuota retirada a la papelera también ocupa el único (proyectoId, periodo):
    // primero la viva y, si no hay, la eliminada (con eliminado explícito la
    // extensión de soft delete no la filtra).
    const donde = { proyectoId: fee.id, periodo: payload.periodo };
    const previa = await tx.cuotaPago.findFirst({ where: { ...donde, eliminado: false } })
      || await tx.cuotaPago.findFirst({ where: { ...donde, eliminado: true } });
    let silencioso = false;
    if (!previa) {
      await tx.cuotaPago.create({ data: { ...datos, proyectoId: fee.id, numero: 0, periodo: payload.periodo } });
    } else if (previa.eliminado) {
      await tx.cuotaPago.update({
        where: { id: previa.id },
        data: { ...datos, estado: 'PENDIENTE', fechaPago: null, eliminado: false, fechaEliminacion: null, eliminadoPor: null },
      });
    } else {
      silencioso = true; // el mes ya tenía su cuenta (p. ej. la del mes en curso, pregenerada)
    }
    await tx.proyecto.update({ where: { id: fee.id }, data: { proximoCobro: new Date(payload.siguiente) } });
    return { ok: true, silencioso };
  });
}
