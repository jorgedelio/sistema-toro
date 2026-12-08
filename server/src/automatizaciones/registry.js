// Registry central: Map<AccionTipo, handler> + Map<reglaKey, Regla>.
// Agregar una automatización nueva = registrar su handler y su regla acá,
// sin if/switch regados por el código.

/** @type {Map<string, (ctx: Object) => Promise<import('./types.js').AccionResultado>>} */
const acciones = new Map();

/** @type {Map<string, import('./types.js').Regla>} */
const reglas = new Map();

export function registrarAccion(tipo, handler) {
  if (acciones.has(tipo)) throw new Error(`Acción duplicada en el registry: ${tipo}`);
  acciones.set(tipo, handler);
}

export function obtenerAccion(tipo) {
  const handler = acciones.get(tipo);
  if (!handler) throw new Error(`Acción no registrada: ${tipo}`);
  return handler;
}

export function registrarRegla(regla) {
  if (reglas.has(regla.key)) throw new Error(`Regla duplicada en el registry: ${regla.key}`);
  reglas.set(regla.key, regla);
}

export const obtenerRegla = (key) => reglas.get(key);
export const listarReglas = () => [...reglas.values()];
export const listarAcciones = () => [...acciones.keys()];

// Solo para tests: dejar el registry limpio entre casos.
export function _limpiarRegistry() {
  acciones.clear();
  reglas.clear();
}
