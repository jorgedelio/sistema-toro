import { prisma } from '../db.js';

// Extrae la IP del request (considerando proxies como Railway).
export function ipDeRequest(req) {
  if (!req) return null;
  const fwd = req.headers?.['x-forwarded-for'];
  if (fwd) return String(fwd).split(',')[0].trim();
  return req.ip || req.socket?.remoteAddress || null;
}

// Registra una acción en el log. Fire-and-forget: nunca lanza ni bloquea la
// operación principal (las rutas la llaman SIN await). Si falla, solo console.error.
export function registrarAccion({ usuarioId, usuarioNombre, accion, entidadTipo, entidadId, entidadNombre, valorAntes, valorDespues, req }) {
  const ip = ipDeRequest(req);
  prisma.logActividad
    .create({
      data: {
        usuarioId: usuarioId ?? null,
        usuarioNombre: usuarioNombre || 'Sistema',
        accion,
        entidadTipo,
        entidadId: entidadId != null ? Number(entidadId) : null,
        entidadNombre: entidadNombre ?? null,
        valorAntes: valorAntes ?? undefined,
        valorDespues: valorDespues ?? undefined,
        ip,
      },
    })
    .catch((e) => console.error('[log] no se pudo registrar la acción:', e.message));
}

// Atajo: deriva usuario/IP del request automáticamente.
export function logDesdeReq(req, datos) {
  registrarAccion({ usuarioId: req?.usuario?.id ?? null, usuarioNombre: req?.usuario?.nombre, req, ...datos });
}

// Compara dos objetos y devuelve solo los campos que cambiaron, como
// { campo: { antes, despues } }. Útil para EDITAR. Ignora campos sensibles.
const SENSIBLES = new Set(['passwordHash', 'password', 'token', 'archivoFactura', 'archivoComprobante']);
export function diffCampos(antes, despues, campos) {
  const claves = campos || [...new Set([...Object.keys(antes || {}), ...Object.keys(despues || {})])];
  const a = {}, d = {};
  for (const k of claves) {
    if (SENSIBLES.has(k)) continue;
    const va = antes?.[k], vd = despues?.[k];
    const norm = (v) => (v instanceof Date ? v.toISOString() : v && typeof v === 'object' ? JSON.stringify(v) : v);
    if (norm(va) !== norm(vd)) { a[k] = va ?? null; d[k] = vd ?? null; }
  }
  return Object.keys(d).length ? { antes: a, despues: d } : null;
}

// Limpieza: elimina logs de más de 6 meses. La agenda la regla limpiar-logs
// del módulo de automatizaciones (scheduler central).
export async function limpiarLogsAntiguos() {
  const limite = new Date();
  limite.setMonth(limite.getMonth() - 6);
  const { count } = await prisma.logActividad.deleteMany({ where: { creadoEn: { lt: limite } } });
  if (count) console.log(`[log] purgados ${count} registros de actividad de más de 6 meses`);
  return count;
}
