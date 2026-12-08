import { prisma } from '../db.js';
import { sendEmail } from './email.js';
import { buildEmailTemplate } from './emailTemplate.js';

// Preferencias de notificación por email + envío con toggles por evento.
// La LÓGICA de qué/cuándo notificar vive en src/automatizaciones/reglas/;
// el scheduling, en src/automatizaciones/scheduler.js.

// Preferencias por defecto (se guardan en Configuracion bajo la clave "notificaciones").
const DEFAULTS = {
  activo: true,
  correo: 'hola@torocontentfactory.com',
  eventos: {
    proyectoPorTerminar: true,
    facturaVencida: true,
    cotizacionSinRespuesta: true,
    resumenSemanal: true,
    facturaPagada: true,
    proyectoCreado: true,
    alertaBackup: true,
  },
};

export async function obtenerPrefs() {
  const fila = await prisma.configuracion.findUnique({ where: { clave: 'notificaciones' } });
  let guardado = {};
  if (fila) { try { guardado = JSON.parse(fila.valor); } catch { guardado = {}; } }
  return {
    activo: guardado.activo ?? DEFAULTS.activo,
    correo: guardado.correo || DEFAULTS.correo,
    eventos: { ...DEFAULTS.eventos, ...(guardado.eventos || {}) },
  };
}

export async function guardarPrefs(prefs) {
  const limpio = {
    activo: !!prefs.activo,
    correo: prefs.correo || DEFAULTS.correo,
    eventos: { ...DEFAULTS.eventos, ...(prefs.eventos || {}) },
  };
  await prisma.configuracion.upsert({
    where: { clave: 'notificaciones' },
    update: { valor: JSON.stringify(limpio) },
    create: { clave: 'notificaciones', valor: JSON.stringify(limpio) },
  });
  return limpio;
}

export const Q = (m, moneda = 'GTQ') => `${moneda === 'USD' ? '$' : 'Q'}${Number(m || 0).toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const fechaLarga = (f) => (f ? new Date(f).toLocaleDateString('es-GT', { day: 'numeric', month: 'long', year: 'numeric' }) : '—');

// Envía una notificación si el evento está activado en las preferencias.
// La usa la acción enviar-email del módulo de automatizaciones.
export async function notificar(tipo, { subject, titulo, subtitulo, items, cta_texto, cta_url }) {
  const prefs = await obtenerPrefs();
  if (!prefs.activo || !prefs.eventos[tipo]) return { ok: true, enviado: false, motivo: 'evento desactivado' };
  const html = buildEmailTemplate({ titulo, subtitulo, items, cta_texto, cta_url });
  return sendEmail({ to: prefs.correo, subject, html });
}

// Correo de prueba (botón en Configuración). Ignora los toggles por evento pero respeta el correo destino.
export async function enviarCorreoPrueba(correoDestino) {
  const prefs = await obtenerPrefs();
  const to = correoDestino || prefs.correo;
  const html = buildEmailTemplate({
    titulo: 'Correo de prueba',
    subtitulo: 'Si recibes este correo, las notificaciones del Sistema Toro funcionan correctamente.',
    items: [
      { icono: '✅', texto: 'Estado', valor: 'Conectado' },
      { icono: '📅', texto: 'Enviado', valor: fechaLarga(new Date()) },
    ],
    cta_texto: 'Ir al sistema', cta_url: '/',
  });
  return sendEmail({ to, subject: '🔔 Correo de prueba — Sistema Toro', html });
}
