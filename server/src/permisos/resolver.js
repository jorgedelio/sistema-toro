// Resolución del objeto de permisos efectivos de un usuario. Se ejecuta UNA
// vez por request (middleware) y todo check posterior lee del resultado.
// Fail-closed: rol desconocido u objeto sin definición → NADA. La única
// excepción es ADMIN: bypass total hard-coded ANTES de tocar la DB, para que
// ninguna tabla vacía/corrupta pueda dejarlo afuera (anti-lockout).
import { prisma } from '../db.js';
import { MATRIZ, OBJETOS, NADA, PERMISOS_ADMIN } from './matriz.js';

/**
 * @param {{ id: number, rol: string, restriccionFinanciera?: boolean }} usuario
 * @param {{ db?: object }} [iny] inyectable para tests
 * @returns {Promise<{admin:boolean, rol:string, flags:object, objetos:object,
 *                    empresaIds:number[]|null, restriccionFinanciera:boolean}>}
 */
export async function resolverPermisos(usuario, iny = {}) {
  if (usuario.rol === 'ADMIN') return PERMISOS_ADMIN; // bypass: sin DB, sin matriz

  const db = iny.db || prisma;
  const base = MATRIZ[usuario.rol];

  // Rol desconocido → sin permisos (fail-closed)
  if (!base) {
    return {
      admin: false, rol: usuario.rol, flags: {},
      objetos: Object.fromEntries(OBJETOS.map((o) => [o, NADA])),
      empresaIds: [], restriccionFinanciera: true,
    };
  }

  // Row-level: empresas asignadas vs todas. Si tiene todas → sin restricción
  // (empresaIds null evita inyectar filtros innecesarios).
  const [asignadas, todas] = await Promise.all([
    db.usuarioEmpresa.findMany({ where: { usuarioId: usuario.id }, select: { empresaId: true } }),
    db.empresa.findMany({ select: { id: true } }),
  ]);
  const ids = asignadas.map((a) => a.empresaId).filter((id) => todas.some((e) => e.id === id));
  const restringidoEmpresa = !todas.every((e) => ids.includes(e.id));
  const empresaIds = restringidoEmpresa ? ids : null;

  const objetos = Object.fromEntries(OBJETOS.map((o) => [o, base.objetos?.[o] ?? base.porDefecto ?? NADA]));

  // Nota y LogActividad son polimórficos (sin empresa resoluble en v1):
  // fail-closed — solo accesibles para usuarios SIN restricción de empresa.
  // TODO(v2): resolver la empresa de nota/log vía entidadTipo+entidadId y
  // levantar esta negación total.
  if (restringidoEmpresa) {
    objetos.nota = NADA;
    objetos.log = NADA;
  }

  return {
    admin: false,
    rol: usuario.rol,
    flags: base.flags || {},
    objetos,
    empresaIds,
    restriccionFinanciera: !!usuario.restriccionFinanciera,
  };
}
