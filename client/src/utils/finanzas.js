// Catálogos de los datos que vienen del TORO Backoffice (los valida el server).

export const ROLES = {
  ADMIN: { nombre: 'Administrador', descripcion: 'Acceso total: aprueba gastos, configura y gestiona usuarios.' },
  CONTABILIDAD: { nombre: 'Contabilidad', descripcion: 'Registra cuentas y gastos, cobra, paga y corre el ciclo. No aprueba gastos ni configura.' },
  EJECUTIVO: { nombre: 'Ejecutivo de cuentas', descripcion: 'Crea clientes, cuentas y gastos. No cobra, no paga, no aprueba.' },
  EDITOR: { nombre: 'Editor', descripcion: 'Opera el sistema y registra cobros, sin tocar usuarios ni configuración.' },
  LECTOR: { nombre: 'Lector', descripcion: 'Solo consulta.' },
};
export const nombreRol = (rol) => ROLES[rol]?.nombre || rol;
export const TONO_ROL = { ADMIN: 'accent', EDITOR: 'info', CONTABILIDAD: 'info', EJECUTIVO: 'info' };

export const PREFERENCIA_FACTURA = { SI: 'Sí', NO: 'No', POR_CONFIRMAR: 'Por confirmar' };

export const ESTILOS_COBRO = {
  MODERNO: 'Moderno', ELEGANTE: 'Elegante', DIVERTIDO: 'Divertido', MINIMAL: 'Minimal',
};

export const TIPOS_CONTENIDO = ['Reels', 'Historias', 'Carruseles', 'Posts', 'Podcast', 'Visitas', 'Fotos', 'Videos'];

/** Texto de los días de crédito de un cliente (null = el valor por defecto). */
export function textoCredito(diasCredito, diasDefault = 5) {
  if (diasCredito === null || diasCredito === undefined) return `${diasDefault} días (por defecto)`;
  if (Number(diasCredito) === 0) return 'Contado';
  return `${diasCredito} ${Number(diasCredito) === 1 ? 'día' : 'días'}`;
}
