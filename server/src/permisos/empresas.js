// Capa 3 (parte request): guard anti-spoof del scoping por empresa.
//
// INERTE con la empresa única: todos los usuarios quedan asignados a Toro
// (migración 20260803120000 + alta/edición en routes/config.js), así que el
// resolver devuelve empresaIds null y ni este guard ni la inyección de db.js
// filtran nada. Se conserva como red fail-closed: un usuario sin asignación
// sigue sin ver datos en vez de verlos todos.
// Hoy cualquier ruta acepta ?empresaId= (filtro de UI); con row-level activo,
// pedir una empresa NO asignada —por query o por body (creates/updates)— se
// rechaza con 403 en vez de obedecerse. La inyección en las queries Prisma
// (db.js) aplica igual como segunda línea: esto da un error claro en lugar
// de respuestas vacías confusas.

/** @returns {{ok: true} | {ok: false, error: string}} */
export function verificarEmpresaSolicitada(req) {
  const ids = req.permisos.empresaIds;
  if (!ids) return { ok: true }; // sin restricción row-level
  for (const valor of [req.query?.empresaId, req.body?.empresaId]) {
    if (valor === undefined || valor === null || valor === '') continue;
    if (!ids.includes(Number(valor))) {
      return { ok: false, error: 'No tenés acceso a los datos de esa empresa' };
    }
  }
  return { ok: true };
}

/**
 * Cadena de resolución de empresa por modelo Prisma (documentación ejecutable
 * del row-level). Modelos ausentes NO se filtran por empresa: o son globales
 * (colaborador, configuracion, usuario, registroBackup) o son polimórficos
 * negados a restringidos en el resolver (nota, logActividad — TODO v2).
 */
/**
 * Padre a validar al CREAR objetos hijo con empresa-por-relación: el create
 * debe probar que el padre es visible dentro del scope ANTES del insert
 * (write-path cruzado entre empresas = el fallo más grave del subsistema).
 * `fk` = campo escalar del body/data; `relacion` = forma connect anidada.
 */
export const PADRE_POR_MODELO = {
  cuotaPago: { modelo: 'proyecto', fk: 'proyectoId', relacion: 'proyecto' },
  cobroCuota: { modelo: 'cuotaPago', fk: 'cuotaId', relacion: 'cuota' },
  unidadProduccion: { modelo: 'proyecto', fk: 'proyectoId', relacion: 'proyecto' },
  asignacionColaborador: { modelo: 'unidadProduccion', fk: 'unidadId', relacion: 'unidad' },
  lineaCotizacion: { modelo: 'cotizacion', fk: 'cotizacionId', relacion: 'cotizacion' },
  actividadOportunidad: { modelo: 'oportunidad', fk: 'oportunidadId', relacion: 'oportunidad' },
  contactoCliente: { modelo: 'cliente', fk: 'clienteId', relacion: 'cliente' },
  campania: { modelo: 'pauta', fk: 'pautaId', relacion: 'pauta' },
  costoCampania: { modelo: 'campania', fk: 'campaniaId', relacion: 'campania' },
};

// Modelos cuyo create lleva empresaId directo en data (se valida contra el scope).
export const CREA_CON_EMPRESA_DIRECTA = ['cliente', 'oportunidad', 'cotizacion', 'proyecto', 'costo', 'pauta', 'contacto'];

/**
 * Valida un create dentro del scope de empresas. Fail-closed: sin empresaId/
 * parentId resoluble, o padre invisible en el scope → denegado.
 * @param {string} modelo  modelo Prisma que se está creando
 * @param {object} data    args.data del create
 * @param {number[]} ids   empresas asignadas
 * @param {object} db      cliente Prisma (extendido: el findFirst del padre ya sale scopeado)
 * @returns {Promise<{ok: true} | {ok: false, error: string}>}
 */
export async function validarCreateEnScope(modelo, data, ids, db) {
  if (CREA_CON_EMPRESA_DIRECTA.includes(modelo)) {
    const empresaId = data?.empresaId ?? data?.empresa?.connect?.id;
    if (empresaId === undefined || empresaId === null) return { ok: false, error: `Creación de ${modelo} sin empresa asignable` };
    if (!ids.includes(Number(empresaId))) return { ok: false, error: 'No tenés acceso a los datos de esa empresa' };
    return { ok: true };
  }
  const padre = PADRE_POR_MODELO[modelo];
  if (!padre) return { ok: true }; // modelo sin scoping por empresa (global)
  const padreId = data?.[padre.fk] ?? data?.[padre.relacion]?.connect?.id;
  if (padreId === undefined || padreId === null) return { ok: false, error: `Creación de ${modelo} sin ${padre.fk}` };
  const visible = await db[padre.modelo].findFirst({ where: { id: Number(padreId) }, select: { id: true } });
  if (!visible) return { ok: false, error: `El ${padre.modelo} destino está fuera de tu alcance de empresas` };
  return { ok: true };
}

export const FILTRO_EMPRESA_POR_MODELO = {
  // raíz
  empresa: (ids) => ({ id: { in: ids } }),
  // empresaId directo
  cliente: (ids) => ({ empresaId: { in: ids } }),
  oportunidad: (ids) => ({ empresaId: { in: ids } }),
  cotizacion: (ids) => ({ empresaId: { in: ids } }),
  proyecto: (ids) => ({ empresaId: { in: ids } }),
  costo: (ids) => ({ empresaId: { in: ids } }),
  pauta: (ids) => ({ empresaId: { in: ids } }),
  contacto: (ids) => ({ empresaId: { in: ids } }),
  // alertas: solo las de sus empresas; las globales (empresaId null, p. ej.
  // caja_baja) quedan ocultas para restringidos — fail-closed
  alerta: (ids) => ({ empresaId: { in: ids } }),
  // por relación (cadena documentada)
  cuotaPago: (ids) => ({ proyecto: { empresaId: { in: ids } } }),
  cobroCuota: (ids) => ({ cuota: { proyecto: { empresaId: { in: ids } } } }),
  // mensajes sin cliente (los de proveedor, F3) quedan ocultos para restringidos — fail-closed
  mensajePreparado: (ids) => ({ cliente: { empresaId: { in: ids } } }),
  unidadProduccion: (ids) => ({ proyecto: { empresaId: { in: ids } } }),
  asignacionColaborador: (ids) => ({ unidad: { proyecto: { empresaId: { in: ids } } } }),
  lineaCotizacion: (ids) => ({ cotizacion: { empresaId: { in: ids } } }),
  actividadOportunidad: (ids) => ({ oportunidad: { empresaId: { in: ids } } }),
  contactoCliente: (ids) => ({ cliente: { empresaId: { in: ids } } }),
  campania: (ids) => ({ pauta: { empresaId: { in: ids } } }),
  costoCampania: (ids) => ({ campania: { pauta: { empresaId: { in: ids } } } }),
};
