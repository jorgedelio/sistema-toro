// Plantilla HTML para los correos de notificación (estilos inline, compatibles con clientes de correo).
// Paleta Toro: encabezado vino con texto crema (10.8:1); naranja para CTA y montos
// (4.6:1 sobre blanco, y el blanco del CTA sobre naranja también 4.6:1).
const VINO = '#500711';
const CREMA = '#F2D69D';
const NARANJA = '#C84D19';
const DASH = process.env.DASHBOARD_URL || 'https://dash.torocontentfactory.com';
const DASH_HOST = DASH.replace(/^https?:\/\//i, '').replace(/\/+$/, '');

// Asegura que el CTA apunte al dashboard (acepta ruta relativa "/proyectos/5" o URL completa).
function resolverUrl(url) {
  if (!url) return DASH;
  if (/^https?:\/\//i.test(url)) return url;
  return `${DASH}${url.startsWith('/') ? '' : '/'}${url}`;
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// items: [{ icono, texto, valor }]
export function buildEmailTemplate({ titulo, subtitulo, items = [], cta_texto, cta_url, nota }) {
  const filas = items.map((it) => `
    <tr>
      <td style="padding:10px 0;border-bottom:1px solid #f0f0f0;font-size:15px;color:#333;">
        <span style="display:inline-block;width:24px;">${it.icono || ''}</span>
        ${esc(it.texto)}
      </td>
      <td style="padding:10px 0;border-bottom:1px solid #f0f0f0;text-align:right;font-weight:700;color:${NARANJA};font-size:15px;white-space:nowrap;">
        ${esc(it.valor ?? '')}
      </td>
    </tr>`).join('');

  const boton = cta_texto ? `
    <tr><td style="padding:28px 0 4px;" align="center">
      <a href="${esc(resolverUrl(cta_url))}" style="display:inline-block;background:${NARANJA};color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:13px 28px;border-radius:10px;">${esc(cta_texto)}</a>
    </td></tr>` : '';

  return `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 1px 4px rgba(0,0,0,0.06);">
        <!-- Header -->
        <tr><td style="background:${VINO};padding:26px 28px;">
          <div style="font-size:20px;font-weight:700;color:${CREMA};letter-spacing:-0.3px;">Sistema Toro</div>
          <div style="font-size:18px;font-weight:700;color:#ffffff;margin-top:8px;">${esc(titulo)}</div>
        </td></tr>
        <!-- Body -->
        <tr><td style="padding:24px 28px;">
          ${subtitulo ? `<p style="margin:0 0 16px;font-size:15px;color:#555;line-height:1.5;">${esc(subtitulo)}</p>` : ''}
          ${items.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${filas}</table>` : ''}
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${boton}</table>
          ${nota ? `<p style="margin:18px 0 0;font-size:13px;color:#737373;line-height:1.5;">${esc(nota)}</p>` : ''}
        </td></tr>
        <!-- Footer -->
        <tr><td style="padding:18px 28px;border-top:1px solid #f0f0f0;">
          <div style="font-size:12px;color:#737373;">Sistema Toro · Toro Content Factory · <a href="${esc(DASH)}" style="color:#737373;text-decoration:none;">${esc(DASH_HOST)}</a></div>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}
