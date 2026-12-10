import { prisma } from '../db.js';
import { registrarAccion } from './log.js';

// Nombre de usuario: lo cambia el propio usuario (PUT /api/auth/nombre) o un
// Admin desde la gestión de usuarios (PUT /api/config/usuarios/:id). Las dos
// rutas pasan por aquí: misma validación, mismo log y mismas copias del nombre.

export const NOMBRE_MIN = 2;
export const NOMBRE_MAX = 80;

const error = (status, mensaje) => Object.assign(new Error(mensaje), { status });

/** Recorta (y colapsa los espacios internos) y valida 2–80 caracteres. Lanza 400. */
export function validarNombre(valor) {
  const nombre = typeof valor === 'string' ? valor.trim().replace(/\s+/g, ' ') : '';
  if (!nombre) throw error(400, 'El nombre es obligatorio');
  if (nombre.length < NOMBRE_MIN) throw error(400, `El nombre debe tener al menos ${NOMBRE_MIN} caracteres`);
  if (nombre.length > NOMBRE_MAX) throw error(400, `El nombre no puede pasar de ${NOMBRE_MAX} caracteres`);
  return nombre;
}

/**
 * Cambia SOLO el nombre (nunca email, rol ni permisos). Un usuario puede cambiar
 * el suyo; el de otro, solo un ADMIN (enforcement aquí, no solo en la ruta).
 * Notas y actividades de oportunidades guardan el nombre del autor copiado
 * (`autorNombre`): se actualizan en la misma transacción para que los
 * comentarios muestren el nombre nuevo. El LogActividad NO se reescribe: es
 * un registro histórico (dice quién era el usuario cuando actuó).
 * @returns {Promise<{ id: number, nombre: string, cambio: boolean }>}
 */
export async function cambiarNombre({ actor, usuarioId, nombre, req }, deps = {}) {
  const db = deps.db ?? prisma;
  const registrar = deps.registrar ?? registrarAccion;
  if (!actor || (actor.id !== usuarioId && actor.rol !== 'ADMIN')) {
    throw error(403, 'Solo puedes cambiar tu propio nombre');
  }
  const limpio = validarNombre(nombre);
  const antes = await db.usuario.findFirst({ where: { id: usuarioId, eliminado: false }, select: { id: true, nombre: true } });
  if (!antes) throw error(404, 'Usuario no encontrado');
  if (antes.nombre === limpio) return { id: usuarioId, nombre: limpio, cambio: false };

  await db.$transaction([
    db.usuario.update({ where: { id: usuarioId }, data: { nombre: limpio } }),
    db.nota.updateMany({ where: { autorId: usuarioId }, data: { autorNombre: limpio } }),
    db.actividadOportunidad.updateMany({ where: { autorId: usuarioId }, data: { autorNombre: limpio } }),
  ]);
  registrar({
    usuarioId: actor.id,
    usuarioNombre: actor.id === usuarioId ? limpio : actor.nombre,
    accion: 'EDITAR',
    entidadTipo: 'USUARIO',
    entidadId: usuarioId,
    entidadNombre: limpio,
    valorAntes: { nombre: antes.nombre },
    valorDespues: { nombre: limpio },
    req,
  });
  return { id: usuarioId, nombre: limpio, cambio: true };
}
