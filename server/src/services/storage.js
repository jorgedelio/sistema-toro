// Almacenamiento de archivos en Cloudflare R2 (API compatible con S3).
// Las credenciales llegan por variables de entorno (Railway). Si no están,
// r2Disponible() es false y el resto del sistema sigue funcionando.
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';

const {
  R2_ACCOUNT_ID,
  R2_ACCESS_KEY_ID,
  R2_SECRET_ACCESS_KEY,
  R2_BUCKET_NAME,
  R2_PUBLIC_URL,
} = process.env;

export const r2Disponible = () =>
  !!(R2_ACCOUNT_ID && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY && R2_BUCKET_NAME);

let cliente;
function getCliente() {
  if (!r2Disponible()) throw new Error('El almacenamiento de archivos (R2) no está configurado');
  if (!cliente) {
    cliente = new S3Client({
      region: 'auto',
      endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
    });
  }
  return cliente;
}

// URL pública del objeto si hay un dominio público configurado (R2_PUBLIC_URL).
export function urlPublica(clave) {
  return R2_PUBLIC_URL ? `${R2_PUBLIC_URL.replace(/\/+$/, '')}/${clave}` : null;
}

export async function subirArchivo({ buffer, contentType, clave }) {
  await getCliente().send(new PutObjectCommand({
    Bucket: R2_BUCKET_NAME,
    Key: clave,
    Body: buffer,
    ContentType: contentType,
  }));
  return clave;
}

// Devuelve { body: stream, contentType } para servir el archivo desde R2.
export async function descargarArchivo(clave) {
  const res = await getCliente().send(new GetObjectCommand({ Bucket: R2_BUCKET_NAME, Key: clave }));
  return { body: res.Body, contentType: res.ContentType || 'application/octet-stream' };
}

export async function eliminarArchivo(clave) {
  await getCliente().send(new DeleteObjectCommand({ Bucket: R2_BUCKET_NAME, Key: clave }));
}

// ── Soporte para múltiples archivos por campo ──
// Cada campo (archivoFactura/archivoComprobante) guarda un JSON con un array de
// { clave, nombre }. Se mantiene compatibilidad con valores antiguos de un solo
// archivo (clave R2 suelta o data URL base64 heredada → array de un elemento).
export function nombreDesdeClave(valor) {
  if (!valor || valor.startsWith('data:')) return 'archivo';
  return valor.split('/').pop();
}

export function parseArchivos(valor) {
  if (!valor) return [];
  if (valor.startsWith('[')) {
    try {
      const arr = JSON.parse(valor);
      return Array.isArray(arr) ? arr.filter((a) => a && a.clave) : [];
    } catch {
      return [];
    }
  }
  // Compat: un solo archivo (clave R2 o base64 heredado)
  return [{ clave: valor, nombre: nombreDesdeClave(valor) }];
}

export function serializeArchivos(arr) {
  return arr && arr.length ? JSON.stringify(arr) : null;
}
