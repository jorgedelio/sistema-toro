// Capacidades de ACCIÓN (los 7 permisos del TORO Backoffice). Ortogonales a
// la matriz rol×objeto (qué datos se ven/editan): estas dicen quién puede
// cobrar, pagar, aprobar, etc. Viven en código, se resuelven desde el rol y
// aplican SIEMPRE, con o sin PERMISOS_GRANULARES_ENABLED: separar quien
// aprueba de quien paga es justamente el punto (decisión D9 del plan).
// ADMIN tiene todas, hard-coded (anti-lockout).

export const CAPACIDADES = Object.freeze(['crear', 'clientes', 'cobrar', 'pagar', 'ciclo', 'aprobar', 'config']);

/** Qué puede hacer cada rol. Rol no listado → ninguna (fail-closed). */
const POR_ROL = {
  // Gerencia del Backoffice
  ADMIN: CAPACIDADES,
  // Contabilidad: registra, cobra, paga y corre el ciclo; no aprueba ni configura
  CONTABILIDAD: ['crear', 'cobrar', 'pagar', 'ciclo'],
  // Ejecutivo de cuentas: crea cuentas/gastos y clientes; no toca dinero
  EJECUTIVO: ['crear', 'clientes'],
  // EDITOR conserva `cobrar`: hoy marca facturas pagadas y eso no se rompe
  EDITOR: ['crear', 'clientes', 'cobrar'],
  LECTOR: [],
};

const ETIQUETA = {
  crear: 'registrar cuentas y gastos', clientes: 'gestionar clientes', cobrar: 'registrar cobros',
  pagar: 'registrar pagos', ciclo: 'ejecutar el ciclo automático', aprobar: 'aprobar gastos',
  config: 'cambiar la configuración financiera',
};

/** @returns {string[]} capacidades del rol */
export function capacidadesDe(rol) {
  if (rol === 'ADMIN') return [...CAPACIDADES];
  return [...(POR_ROL[rol] || [])];
}

export function tieneCapacidad(usuario, capacidad) {
  if (!usuario) return false;
  if (usuario.rol === 'ADMIN') return true;
  return (POR_ROL[usuario.rol] || []).includes(capacidad);
}

/** Middleware: 403 con mensaje si el usuario no tiene la capacidad. */
export const requiereCapacidad = (capacidad) => (req, res, next) => {
  if (tieneCapacidad(req.usuario, capacidad)) return next();
  res.status(403).json({ error: `Tu rol no permite ${ETIQUETA[capacidad] || capacidad}` });
};

/** Para checks dentro de un handler: lanza un 403 con mensaje. */
export function exigirCapacidad(usuario, capacidad) {
  if (!tieneCapacidad(usuario, capacidad)) {
    throw Object.assign(new Error(`Tu rol no permite ${ETIQUETA[capacidad] || capacidad}`), { status: 403 });
  }
}
