export const simbolo = (moneda) => (moneda === 'USD' ? '$' : 'Q');

export function dinero(monto, moneda = 'GTQ') {
  return `${simbolo(moneda)}${Number(monto || 0).toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function dineroCorto(monto, moneda = 'GTQ') {
  const n = Number(monto || 0);
  if (Math.abs(n) >= 1000) return `${simbolo(moneda)}${(n / 1000).toLocaleString('es-GT', { maximumFractionDigits: 1 })}k`;
  return dinero(n, moneda);
}

export function fechaCorta(f) {
  if (!f) return '—';
  return new Date(f).toLocaleDateString('es-GT', { day: '2-digit', month: 'short', year: 'numeric' });
}

// Formatea una fecha "solo día" (vencimiento, envío, pago) sin corrimiento por zona
// horaria: las fechas se guardan como medianoche UTC (2026-06-22T00:00:00.000Z) y
// convertirlas a hora local (UTC-6) mostraría el día anterior. Anclamos al mediodía.
export function fechaDia(f) {
  if (!f) return '—';
  const soloDia = String(f).split('T')[0]; // YYYY-MM-DD
  return new Date(`${soloDia}T12:00:00`).toLocaleDateString('es-GT', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function fechaInput(f) {
  if (!f) return '';
  // Tomar la parte YYYY-MM-DD directamente, sin conversión de zona horaria
  return String(f).split('T')[0];
}

export const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

export const ETAPAS_VENTA = [
  { id: 'CONTACTO_ESTABLECIDO', nombre: 'Contacto establecido' },
  { id: 'REUNION_AGENDADA', nombre: 'Reunión agendada' },
  { id: 'HACIENDO_COTIZACION', nombre: 'Haciendo cotización' },
  { id: 'COTIZACION_ENVIADA', nombre: 'Cotización enviada' },
  { id: 'NEGOCIO_COMENZADO', nombre: 'Negocio comenzado' },
  { id: 'CIERRE_GANADO', nombre: 'Cierre ganado' },
  { id: 'CIERRE_PERDIDO', nombre: 'Cierre perdido' },
];

export const ETAPAS_PRODUCCION = [
  { id: 'GRABACION', nombre: 'Grabación' },
  { id: 'EDICION_AUDIO', nombre: 'Edición de audio' },
  { id: 'DISENO_PORTADA', nombre: 'Diseño de portada' },
  { id: 'EDICION_VIDEO', nombre: 'Edición de video' },
  { id: 'PUBLICACION', nombre: 'Publicación' },
];

export const ESTADOS_COTIZACION = {
  BORRADOR: { nombre: 'Borrador', clase: 'bg-neutral-200 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300' },
  ENVIADA: { nombre: 'Enviada', clase: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300' },
  ACEPTADA: { nombre: 'Aceptada', clase: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300' },
  RECHAZADA: { nombre: 'Rechazada', clase: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300' },
};
