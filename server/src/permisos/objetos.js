// Capa 1: object-level CRUD. Traduce método HTTP → capacidad y verifica contra
// el objeto de permisos resuelto. Fail-closed en todo lo desconocido.

/**
 * GET → canRead · POST → canCreate · PUT/PATCH → canUpdate · DELETE → canSoftDelete.
 * Excepciones por semántica de ruta:
 *  - papelera: DELETE/POST destruyen o restauran definitivamente → canDestroy
 *    (el módulo entero es Admin-only por defecto en la matriz, esto es cinturón).
 *  - acciones POST que son operaciones de actualización (pagar/despagar cuota,
 *    mover tarjeta, duplicar) siguen siendo canCreate/canUpdate según método —
 *    v1 no distingue por sufijo de ruta; la matriz por objeto es la que manda.
 */
export function capacidadDeMetodo(metodo, ruta = '') {
  if (ruta.startsWith('/papelera')) return 'canDestroy';
  switch (metodo) {
    case 'GET': case 'HEAD': return 'canRead';
    case 'POST': return 'canCreate';
    case 'PUT': case 'PATCH': return 'canUpdate';
    case 'DELETE': return 'canSoftDelete';
    default: return 'canDestroy'; // método exótico → la capacidad más alta (fail-closed)
  }
}

/**
 * @returns {{ok: true} | {ok: false, error: string}}
 */
export function verificarObjeto(permisos, objeto, capacidad) {
  if (!objeto) return { ok: false, error: 'Ruta sin permiso definido' }; // fail-closed
  const caps = permisos.objetos?.[objeto];
  if (!caps || !caps[capacidad]) {
    return { ok: false, error: `Tu rol no tiene permiso de ${ETIQUETA[capacidad] || capacidad} sobre ${objeto}` };
  }
  return { ok: true };
}

const ETIQUETA = {
  canRead: 'lectura', canCreate: 'creación', canUpdate: 'edición',
  canSoftDelete: 'eliminación', canDestroy: 'destrucción',
};
