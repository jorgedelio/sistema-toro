// Envío de correo vía la API HTTP de Resend.
// Railway Hobby bloquea el SMTP saliente (puerto 587 → Connection timeout), así que
// usamos la API HTTP en vez de nodemailer/SMTP.
const { RESEND_API_KEY, SMTP_FROM, SMTP_FROM_ADMIN } = process.env;

// Se conserva el nombre `smtpConfigurado` para no tocar los módulos que ya lo importan
// (p. ej. routes/config.js). Ahora refleja si Resend está configurado.
export function smtpConfigurado() {
  return Boolean(RESEND_API_KEY);
}

// Remitentes: hoy ambos salen de hola@torocontentfactory.com. Se conservan las dos
// variables (SMTP_FROM para alertas automáticas, SMTP_FROM_ADMIN para correos directos
// al usuario) para poder separarlos después sin tocar código.
const REMITENTE_TORO = 'Sistema Toro <hola@torocontentfactory.com>';
const FROM = SMTP_FROM || REMITENTE_TORO;
const FROM_ADMIN = SMTP_FROM_ADMIN || REMITENTE_TORO;

// Núcleo de envío. Degradación elegante (si no hay API key, solo registra en consola)
// y nunca lanza excepción. Devuelve { ok, enviado, motivo } o { ok, enviado, messageId }.
async function enviar({ to, subject, html, from }) {
  if (!smtpConfigurado()) {
    console.warn(`[email] Resend no configurado — se omitió el envío a ${to}: "${subject}"`);
    return { ok: true, enviado: false, motivo: 'Resend no configurado' };
  }
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: Array.isArray(to) ? to : [to],
        subject,
        html,
      }),
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.message || `Error al enviar correo via Resend (HTTP ${response.status})`);
    }
    const data = await response.json().catch(() => ({}));
    console.log(`[email] enviado a ${to} desde ${from}: "${subject}" (${data.id || 'sin id'})`);
    return { ok: true, enviado: true, messageId: data.id };
  } catch (e) {
    console.error(`[email] error al enviar a ${to}: ${e.message}`);
    return { ok: false, enviado: false, motivo: e.message };
  }
}

// Notificaciones automáticas (alertas, resumen, correo de prueba): remitente SMTP_FROM.
export async function sendEmail({ to, subject, html }) {
  return enviar({ to, subject, html, from: FROM });
}

// Correos directos al usuario (p. ej. recuperación de contraseña): remitente SMTP_FROM_ADMIN.
export async function sendEmailAdmin({ to, subject, html }) {
  return enviar({ to, subject, html, from: FROM_ADMIN });
}
