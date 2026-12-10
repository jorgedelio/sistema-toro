// Acción a9: deja el mensaje al proveedor en la Bandeja y marca el gasto como
// «factura solicitada», juntos: un mensaje sin marca se repetiría y una marca
// sin mensaje dejaría la factura sin pedir.
export default async function pedirFactura({ db, payload }) {
  const id = Number(payload?.costoId);
  if (!Number.isInteger(id) || !payload?.mensaje) return { ok: false, error: 'pedir-factura sin gasto o mensaje' };
  return db.$transaction(async (tx) => {
    const { count } = await tx.costo.updateMany({
      where: { id, eliminado: false, facturaPedida: false, numeroFactura: null },
      data: { facturaPedida: true },
    });
    if (!count) return { ok: true, silencioso: true }; // ya llegó la factura o ya se pidió
    const mensaje = await tx.mensajePreparado.create({ data: payload.mensaje });
    return { ok: true, mensajeId: mensaje.id };
  });
}
