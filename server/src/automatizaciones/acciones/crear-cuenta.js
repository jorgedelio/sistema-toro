// Acción: crea una cuenta por cobrar de un proyecto (emisión = hoy GT, vence
// según el crédito del cliente). La usa proyecto-terminado-cxc (a1).
import { fechaVencimiento } from '../../services/fiscal.js';
import { obtenerFinanzas } from '../../services/config.js';
import { soloDia } from '../../services/fees.js';

export default async function crearCuenta({ db, payload, deps }) {
  const p = await db.proyecto.findFirst({
    where: { id: payload.proyectoId, eliminado: false },
    include: { cliente: { select: { diasCredito: true, preferenciaFactura: true } } },
  });
  if (!p) return { ok: true, silencioso: true };
  const { diasCreditoDefault } = deps?.finanzas || await obtenerFinanzas();
  const emision = soloDia(payload.emision);
  await db.cuotaPago.create({
    data: {
      proyectoId: p.id, numero: 0, descripcion: payload.descripcion, monto: payload.monto, moneda: p.moneda,
      fechaEmision: emision, fechaEnvio: emision,
      fechaVencimiento: fechaVencimiento(emision, p.cliente?.diasCredito, diasCreditoDefault),
      sinFactura: p.cliente?.preferenciaFactura === 'NO', origen: payload.origen,
    },
  });
  return { ok: true };
}
