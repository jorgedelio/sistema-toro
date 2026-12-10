// Acción: dejar un MensajePreparado para copiar y enviar a mano (D8: nada se
// envía solo). payload.soloMarcar = etapa alcanzada que no lleva mensaje (F4):
// el motor la anota en el ledger y no la cuenta como acción.
export default async function prepararMensaje({ db, payload }) {
  if (payload?.soloMarcar) return { ok: true, silencioso: true };
  if (!payload?.mensaje) return { ok: false, error: 'preparar-mensaje sin mensaje' };
  const mensaje = await db.mensajePreparado.create({ data: payload.mensaje });
  return { ok: true, mensajeId: mensaje.id };
}
