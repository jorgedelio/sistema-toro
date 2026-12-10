import { prisma } from '../db.js';

export async function obtenerConfig() {
  const filas = await prisma.configuracion.findMany();
  const config = Object.fromEntries(filas.map((f) => [f.clave, f.valor]));
  return {
    tipoCambio: Number(config.tipoCambio || 7.8),
    umbralCaja: Number(config.umbralCaja || 0),
    ...config,
  };
}

// ── Parámetros financieros (TORO Backoffice) ──
// Viven en Configuracion (clave/valor). Los datos de depósito de la imagen de
// cobro (sobre todo el número de cuenta) son SENSIBLES: nunca salen por
// GET /api/config; solo por GET /api/config/finanzas a quien tenga `cobrar`
// o `config`. En la Fase 4 pasan a la CuentaBancaria principal.
export const CLAVES_DEPOSITO = ['cobroBanco', 'cobroTipoCuenta', 'cobroNumeroCuenta', 'cobroANombreDe'];

// Mensaje por defecto de la imagen de cobro (el mismo del Backoffice).
export const MENSAJE_EQUIPO_DEFAULT =
  'Gracias por confiar en nosotros para contar la historia de tu marca. Cada pieza la creamos con todo el corazón del equipo TORO. ¡Seguimos creando juntos!';

/** Config sin los datos de depósito (lo que puede ver cualquier sesión). */
export function configPublica(config) {
  const copia = { ...config };
  for (const k of CLAVES_DEPOSITO) delete copia[k];
  return copia;
}

/**
 * Parámetros financieros con sus defaults. El mínimo de caja ES `umbralCaja`
 * (unificado, decisión D9): lo usa la regla caja-umbral y luego el flujo de
 * 8 semanas.
 */
export async function obtenerFinanzas() {
  const c = await obtenerConfig();
  const n = (v, def) => (v === undefined || v === null || v === '' || !Number.isFinite(Number(v)) ? def : Number(v));
  return {
    umbralAprobacion: n(c.umbralAprobacion, 0),
    minimoCaja: n(c.umbralCaja, 0),
    diasCreditoDefault: n(c.diasCreditoDefault, 5),
    cobroWhatsapp: c.cobroWhatsapp || '',
    mensajeEquipo: c.mensajeEquipo || '',
    deposito: {
      banco: c.cobroBanco || '',
      tipoCuenta: c.cobroTipoCuenta || '',
      numeroCuenta: c.cobroNumeroCuenta || '',
      aNombreDe: c.cobroANombreDe || '',
    },
  };
}
