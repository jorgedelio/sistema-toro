// Estados de contacto (CRM) compartidos por la tabla, el kanban y el panel lateral.
export const ESTADOS = ['Nuevo', 'Abierto', 'En curso', 'Negocio abierto', 'Sin calificar', 'Intento de contacto', 'Conectado', 'Mal momento'];

// Tono semántico por estado: badge de la tabla/panel y punto del carril del kanban.
// Sin tono = neutro.
export const ESTADO_TONO = {
  'Nuevo': undefined,
  'Abierto': 'info',
  'En curso': 'warning',
  'Negocio abierto': 'success',
  'Sin calificar': 'danger',
  'Intento de contacto': 'accent',
  'Conectado': 'success',
  'Mal momento': 'danger',
};

// Orden de columnas del kanban (distinto del orden del selector).
export const ORDEN_KANBAN = ['Nuevo', 'Intento de contacto', 'Conectado', 'En curso', 'Negocio abierto', 'Mal momento', 'Sin calificar', 'Abierto'];

export const iniciales = (nombre) => (nombre || '?').split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
