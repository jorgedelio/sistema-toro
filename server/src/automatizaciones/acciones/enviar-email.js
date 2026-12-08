// Acción: enviar email de notificación vía Resend (remitente SMTP_FROM, por defecto hola@torocontentfactory.com).
// Reusa notificar() de services/notificaciones.js, que respeta los toggles por evento
// de Configuracion['notificaciones'] (paridad exacta con el comportamiento previo).
import { notificar } from '../../services/notificaciones.js';
import { barridoEmailsHabilitados } from '../flags.js';

/**
 * payload esperado: { tipoEvento, subject, titulo, subtitulo, items, cta_texto, cta_url }
 * `tipoEvento` = clave del toggle de preferencias (facturaVencida, resumenSemanal, …).
 * Con el toggle apagado se considera SUCCESS (igual que antes: el flag se marcaba
 * aunque el email no saliera), para no re-disparar al reactivarlo.
 *
 * Gate de deploy POR REGLA: solo si la regla declara `gateBarrido: true`
 * (emails de barrido que podrían dispararse en masa contra histórico) y
 * AUTOMATIZACIONES_BARRIDO_EMAIL_ENABLED está apagado (default), se suprime el
 * envío devolviendo SUCCESS — el ledger marca el disparo como hecho y encender
 * el gate después no genera ráfaga retroactiva. Las reglas transaccionales
 * (sin gateBarrido) NUNCA se suprimen. Ver flags.js.
 * @param {import('../types.js').AccionContext} ctx
 * @returns {Promise<import('../types.js').AccionResultado>}
 */
export default async function enviarEmail({ payload, deps, regla }) {
  const { tipoEvento, ...contenido } = payload;
  if (regla?.gateBarrido === true) {
    const habilitado = deps?.barridoEmailsHabilitados ? deps.barridoEmailsHabilitados() : barridoEmailsHabilitados();
    if (!habilitado) {
      console.log(`[automatizaciones] email de barrido suprimido (AUTOMATIZACIONES_BARRIDO_EMAIL_ENABLED apagado): "${contenido.subject}"`);
      return { ok: true, suprimido: true };
    }
  }
  const enviar = deps?.notificar || notificar;
  const res = await enviar(tipoEvento, contenido);
  if (res?.ok === false) return { ok: false, error: res.motivo || 'fallo al enviar email' };
  return { ok: true };
}
