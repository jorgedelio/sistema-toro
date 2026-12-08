// Estados de contacto (CRM) compartidos por la tabla, el kanban y el panel lateral.
export const ESTADOS = ['Nuevo', 'Abierto', 'En curso', 'Negocio abierto', 'Sin calificar', 'Intento de contacto', 'Conectado', 'Mal momento'];

// Clases del badge (fondo claro) por estado.
export const ESTADO_COLOR = {
  'Nuevo': 'bg-neutral-200 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300',
  'Abierto': 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  'En curso': 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  'Negocio abierto': 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300',
  'Sin calificar': 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  'Intento de contacto': 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300',
  'Conectado': 'bg-emerald-200 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300',
  'Mal momento': 'bg-rose-100 text-rose-600 dark:bg-rose-900/30 dark:text-rose-300',
};

// Color sólido (fondo + texto blanco) para los headers de columna del kanban.
export const ESTADO_HEADER = {
  'Nuevo': 'bg-neutral-500',
  'Intento de contacto': 'bg-orange-500',
  'Conectado': 'bg-emerald-600',
  'En curso': 'bg-amber-500',
  'Negocio abierto': 'bg-green-600',
  'Mal momento': 'bg-rose-500',
  'Sin calificar': 'bg-red-600',
  'Abierto': 'bg-blue-600',
};

// Orden de columnas del kanban (distinto del orden del selector).
export const ORDEN_KANBAN = ['Nuevo', 'Intento de contacto', 'Conectado', 'En curso', 'Negocio abierto', 'Mal momento', 'Sin calificar', 'Abierto'];

export const iniciales = (nombre) => (nombre || '?').split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
