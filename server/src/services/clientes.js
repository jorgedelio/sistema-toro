// Datos de cliente heredados del TORO Backoffice: validación pura (testeable)
// y reglas de nombre único. Los permisos por campo viven en routes/clientes.js.

export const TIPOS_CONTENIDO = ['Reels', 'Historias', 'Carruseles', 'Posts', 'Podcast', 'Visitas', 'Fotos', 'Videos'];
export const ESTILOS_COBRO = ['MODERNO', 'ELEGANTE', 'DIVERTIDO', 'MINIMAL'];
export const PREFERENCIAS_FACTURA = ['SI', 'NO', 'POR_CONFIRMAR'];

// Campos que en el Backoffice edita solo Gerencia (`config`) y los de la marca
// de la imagen de cobro (`clientes`).
export const CAMPOS_CONFIG = ['preferenciaFactura', 'diasCredito', 'paquete', 'notaPendiente', 'notaResuelta'];
export const CAMPOS_MARCA = ['instagram', 'colorMarca1', 'colorMarca2', 'colorMarca3', 'estiloCobro', 'contenidoMensual'];

const errorDato = (mensaje) => Object.assign(new Error(mensaje), { status: 400 });

/** Nombre normalizado para comparar: sin acentos, mayúsculas, espacios simples. */
export function normalizarNombre(s) {
  return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
}

const textoONull = (v, max, campo) => {
  if (v === null || v === undefined) return null;
  const t = String(v).trim();
  if (t.length > max) throw errorDato(`${campo}: máximo ${max} caracteres`);
  return t || null;
};

/**
 * Valida y normaliza los campos del Backoffice presentes en `b`. Los ausentes
 * (undefined) no se tocan. Lanza 400 con mensaje ante un dato inválido.
 * @returns {object} data para Prisma
 */
export function datosBackoffice(b = {}) {
  const d = {};
  if (b.preferenciaFactura !== undefined) {
    if (!PREFERENCIAS_FACTURA.includes(b.preferenciaFactura)) throw errorDato('Preferencia de factura inválida');
    d.preferenciaFactura = b.preferenciaFactura;
  }
  if (b.diasCredito !== undefined) {
    if (b.diasCredito === null || b.diasCredito === '') d.diasCredito = null;
    else {
      const n = Number(b.diasCredito);
      if (!Number.isInteger(n) || n < 0 || n > 120) throw errorDato('Días de crédito: un número entero de 0 a 120');
      d.diasCredito = n;
    }
  }
  if (b.paquete !== undefined) d.paquete = textoONull(b.paquete, 300, 'Paquete');
  if (b.notaPendiente !== undefined) d.notaPendiente = textoONull(b.notaPendiente, 1000, 'Nota');
  if (b.notaResuelta !== undefined) d.notaResuelta = !!b.notaResuelta;
  if (b.instagram !== undefined) {
    const ig = textoONull(b.instagram, 60, 'Instagram');
    d.instagram = ig ? ig.replace(/^@+/, '') || null : null;
  }
  for (const k of ['colorMarca1', 'colorMarca2', 'colorMarca3']) {
    if (b[k] === undefined) continue;
    if (b[k] === null || b[k] === '') { d[k] = null; continue; }
    if (!/^#[0-9a-fA-F]{6}$/.test(String(b[k]))) throw errorDato('Los colores van en formato #rrggbb');
    d[k] = String(b[k]).toLowerCase();
  }
  if (b.estiloCobro !== undefined) {
    if (b.estiloCobro === null || b.estiloCobro === '') d.estiloCobro = null;
    else if (!ESTILOS_COBRO.includes(b.estiloCobro)) throw errorDato('Estilo de imagen inválido');
    else d.estiloCobro = b.estiloCobro;
  }
  if (b.contenidoMensual !== undefined) {
    const lista = b.contenidoMensual ?? [];
    if (!Array.isArray(lista) || lista.length > 20) throw errorDato('Contenido mensual inválido');
    const vistos = new Set();
    d.contenidoMensual = [];
    for (const item of lista) {
      const tipo = textoONull(item?.tipo, 40, 'Tipo de contenido');
      const cantidad = Number(item?.cantidad);
      if (!tipo) throw errorDato('Cada pieza de contenido necesita un tipo');
      if (!Number.isInteger(cantidad) || cantidad < 0 || cantidad > 999) throw errorDato(`Cantidad inválida para ${tipo}`);
      const clave = normalizarNombre(tipo);
      if (vistos.has(clave)) throw errorDato(`${tipo} está repetido`);
      vistos.add(clave);
      if (cantidad > 0) d.contenidoMensual.push({ tipo, cantidad });
    }
  }
  return d;
}

/** Campos de `data` cuyo valor cambia respecto de `antes`. */
export function camposQueCambian(data, antes, campos) {
  return campos.filter((k) => k in data && JSON.stringify(data[k] ?? null) !== JSON.stringify(antes?.[k] ?? null));
}

/**
 * ¿Ya existe otro cliente con el mismo nombre (sin acentos ni mayúsculas)?
 * El Backoffice no admite nombres repetidos.
 */
export async function nombreDuplicado(db, nombre, exceptoId = null) {
  const objetivo = normalizarNombre(nombre);
  const todos = await db.cliente.findMany({ where: { eliminado: false }, select: { id: true, nombre: true } });
  return todos.some((c) => c.id !== exceptoId && normalizarNombre(c.nombre) === objetivo);
}

// Firmas de archivo (no basta el mimetype que manda el navegador)
export function tipoImagenPorFirma(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}
