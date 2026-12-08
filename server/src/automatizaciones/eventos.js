// Emisor de eventos de dominio (DB_EVENT). Se invoca desde los puntos ya
// existentes del código (marcar cuota pagada, enviar cotización, crear proyecto…)
// SIN reescribir esos flujos: solo se inserta la emisión.
//
// Fire-and-forget seguro: nunca lanza (los call sites no deben romperse por una
// automatización fallida), igual que las notificaciones previas.
import { listarReglas } from './registry.js';
import { ejecutarRegla } from './motor.js';
import { TRIGGER } from './types.js';

/**
 * Dispara todas las reglas DB_EVENT activas cuyo `evento` matchee.
 * @param {string} nombre  ej. 'cuota.pagada', 'cotizacion.enviada', 'proyecto.creado'
 * @param {Object} payload datos del evento (ids de entidades)
 * @param {{ profundidad?: number }} [opts] control de encadenamiento
 * @param {{ db?: Object, log?: Function, deps?: Object }} [inyectados] para tests
 */
export async function emitirEvento(nombre, payload = {}, opts = {}, inyectados = {}) {
  const interesadas = listarReglas().filter((r) => r.trigger === TRIGGER.DB_EVENT && r.evento === nombre);
  const resultados = [];
  for (const regla of interesadas) {
    try {
      resultados.push(await ejecutarRegla(regla, { payload, profundidad: opts.profundidad || 0 }, inyectados));
    } catch (e) {
      console.error(`[automatizaciones] evento "${nombre}" → regla "${regla.key}" falló:`, e.message);
    }
  }
  return resultados;
}
