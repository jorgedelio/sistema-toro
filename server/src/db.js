import { PrismaClient } from '@prisma/client';
import { scopeActual } from './permisos/contexto.js';
import {
  FILTRO_EMPRESA_POR_MODELO, PADRE_POR_MODELO, CREA_CON_EMPRESA_DIRECTA, validarCreateEnScope,
} from './permisos/empresas.js';

// Modelos con soft delete: las lecturas excluyen los eliminados por defecto.
export const MODELOS_SOFT_DELETE = [
  'empresa', 'cliente', 'colaborador', 'oportunidad', 'cotizacion', 'proyecto', 'cuotaPago', 'cobroCuota', 'mensajePreparado', 'costo', 'gastoFijo', 'cuentaBancaria', 'movimientoBancario', 'estadoCuentaTarjeta',
  'pauta', 'campania', 'nota', 'actividadOportunidad', 'usuario', 'contacto',
  // automatizacion sí; automatizacionEjecucion NO (ledger inmutable append-only:
  // un soft delete ahí rompería la idempotencia y el @@unique de forma irrecuperable)
  'automatizacion',
  'usuarioEmpresa',
  'apiKeyMcp',
];

const OPERACIONES_LECTURA = ['findMany', 'findFirst', 'findFirstOrThrow', 'count', 'aggregate', 'groupBy'];
// Escrituras dirigidas a filas existentes: con scope activo se verifica primero
// que la fila sea visible dentro de las empresas asignadas (fail-closed).
const OPERACIONES_ESCRITURA_GUARDADA = ['update', 'delete'];

// Row-level por empresa: si hay un scope activo en el AsyncLocalStorage (lo
// setea el middleware de permisos con el flag granular ON), se agrega el filtro
// de empresa del modelo COMPONIÉNDOLO con AND — nunca pisa el where existente
// ni el eliminado:false del soft delete. Sin store (scripts, scheduler, admin,
// flag OFF) no se inyecta nada.
const filtroRowLevel = (modelo) => {
  const scope = scopeActual();
  if (!scope?.empresaIds) return null;
  const construir = FILTRO_EMPRESA_POR_MODELO[modelo];
  return construir ? construir(scope.empresaIds) : null;
};

const MODELOS = [...new Set([...MODELOS_SOFT_DELETE, ...Object.keys(FILTRO_EMPRESA_POR_MODELO)])];

const query = {};
for (const modelo of MODELOS) {
  query[modelo] = {};
  const conSoftDelete = MODELOS_SOFT_DELETE.includes(modelo);

  for (const op of OPERACIONES_LECTURA) {
    query[modelo][op] = ({ args, query: ejecutar }) => {
      // 1) soft delete (inyección original, intacta): salvo que la consulta
      //    defina `eliminado` explícitamente (la Papelera pide eliminado: true)
      if (conSoftDelete && args.where?.eliminado === undefined) {
        args.where = { ...args.where, eliminado: false };
      }
      // 2) row-level por empresa: se suma con AND, sin tocar lo anterior
      const filtro = filtroRowLevel(modelo);
      if (filtro) args.where = { AND: [args.where ?? {}, filtro] };
      return ejecutar(args);
    };
  }

  for (const op of OPERACIONES_ESCRITURA_GUARDADA) {
    query[modelo][op] = async ({ args, query: ejecutar }) => {
      const filtro = filtroRowLevel(modelo);
      if (filtro) {
        // La fila objetivo debe ser visible dentro del scope. findFirst pasa por
        // esta misma extensión (aplica scope + eliminado). Un where exótico que
        // findFirst no acepte se trata como denegado (fail-closed).
        let visible = null;
        try {
          visible = await prisma[modelo].findFirst({ where: args.where, select: { id: true } });
        } catch {
          visible = null;
        }
        if (!visible) {
          const e = new Error(`Registro fuera de tu alcance de empresas (${modelo})`);
          e.status = 403;
          throw e;
        }
      }
      return ejecutar(args);
    };
  }

  // updateMany/deleteMany: el filtro se compone directo en el where
  for (const op of ['updateMany', 'deleteMany']) {
    query[modelo][op] = ({ args, query: ejecutar }) => {
      const filtro = filtroRowLevel(modelo);
      if (filtro) args.where = { AND: [args.where ?? {}, filtro] };
      return ejecutar(args);
    };
  }

  // create/createMany: write-path cruzado entre empresas. Con scope activo, el
  // create de un modelo con empresaId directo valida data.empresaId, y el de un
  // hijo por relación resuelve al padre con findFirst (que sale scopeado por
  // esta misma extensión) — padre invisible → 403 ANTES del insert.
  if (CREA_CON_EMPRESA_DIRECTA.includes(modelo) || PADRE_POR_MODELO[modelo]) {
    query[modelo].create = async ({ args, query: ejecutar }) => {
      const scope = scopeActual();
      if (scope?.empresaIds) {
        const v = await validarCreateEnScope(modelo, args.data, scope.empresaIds, prisma);
        if (!v.ok) { const e = new Error(v.error); e.status = 403; throw e; }
      }
      return ejecutar(args);
    };
    query[modelo].createMany = async ({ args, query: ejecutar }) => {
      const scope = scopeActual();
      if (scope?.empresaIds) {
        const filas = Array.isArray(args.data) ? args.data : [args.data];
        for (const fila of filas) {
          const v = await validarCreateEnScope(modelo, fila, scope.empresaIds, prisma);
          if (!v.ok) { const e = new Error(v.error); e.status = 403; throw e; }
        }
      }
      return ejecutar(args);
    };
  }
}

export const prisma = new PrismaClient().$extends({ query });
