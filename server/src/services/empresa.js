// Empresa única. Toro es la única empresa del sistema: el modelo Empresa, las
// columnas empresaId y UsuarioEmpresa se conservan (la arquitectura multiempresa
// heredada sigue en la base), pero la empresa ya no se elige en ningún lado.
// Toda creación la asigna el servidor con este helper; un empresaId que llegue
// en el body o en la query se ignora.
//
// La fila vive en la base (la crea el seed, idempotente) y guarda los datos
// fiscales de Toro (nombre, NIT, régimen, dirección), que se editan en
// Configuración → Datos de Toro y leen los PDF.
import { prisma } from '../db.js';

let cache = null;

/** Empresa activa con el id más bajo. Se cachea; `invalidarEmpresaUnica()` tras editarla. */
export async function empresaUnica() {
  if (!cache) {
    cache = prisma.empresa
      .findFirst({ where: { eliminado: false }, orderBy: { id: 'asc' } })
      .then((e) => {
        if (!e) {
          cache = null;
          const err = new Error('No existe la empresa de Toro en la base: corré el seed (npm run db:seed)');
          err.status = 500;
          throw err;
        }
        return e;
      }, (e) => { cache = null; throw e; });
  }
  return cache;
}

export async function idEmpresaUnica() {
  return (await empresaUnica()).id;
}

export function invalidarEmpresaUnica() {
  cache = null;
}

// Al arrancar: si la base tiene más de una empresa activa (resto de la
// arquitectura multiempresa), sus registros se mezclarían con los de Toro al
// no haber filtros. Solo se avisa; no se toca ningún dato.
export async function avisarSiHayVariasEmpresas() {
  const activas = await prisma.empresa.findMany({ where: { eliminado: false }, select: { id: true, nombre: true }, orderBy: { id: 'asc' } });
  if (activas.length > 1) {
    console.warn(`[empresa única] Hay ${activas.length} empresas activas (${activas.map((e) => `${e.id}: ${e.nombre}`).join(', ')}). ` +
      `El sistema usa solo la de id ${activas[0].id}; los datos de las demás se ven mezclados.`);
  }
}
