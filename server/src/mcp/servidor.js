// Métodos del servidor MCP. La decisión central: el MCP pasa POR la capa de
// permisos, no la rodea. Cada tools/call:
//   1. resuelve los permisos del usuario del token (mismo resolver que HTTP);
//      con PERMISOS_GRANULARES_ENABLED apagado se comporta como el sistema hoy
//   2. object-level: la tool declara su `objeto` y se exige canRead
//   3. row-level: la ejecución corre dentro del MISMO AsyncLocalStorage que
//      las rutas normales → la extensión Prisma scopea las queries de los
//      services reusados sin tocarlos
//   4. field-level: restriccionFinanciera → limpiarFinanciero() sobre el
//      resultado antes de armar la respuesta (los montos no salen del server)
import { granularesActivos } from '../permisos/flags.js';
import { resolverPermisos } from '../permisos/resolver.js';
import { verificarObjeto } from '../permisos/objetos.js';
import { limpiarFinanciero } from '../permisos/campos.js';
import { contextoPermisos } from '../permisos/contexto.js';
import { listarTools, obtenerTool } from './registry.js';
import { dbLectura } from './db-lectura.js';
import { ERRORES, RpcError } from './transporte.js';

const PROTOCOL_VERSION = '2024-11-05';

// Validador de inputSchema hecho a mano (schemas flat: tipos + required + enum).
// Exportado para tests.
export function validarArgs(schema, args = {}) {
  const errores = [];
  for (const requerido of schema.required || []) {
    if (args[requerido] === undefined) errores.push(`falta el argumento requerido "${requerido}"`);
  }
  for (const [clave, valor] of Object.entries(args)) {
    const prop = schema.properties?.[clave];
    if (!prop) { errores.push(`argumento desconocido: "${clave}"`); continue; }
    if (prop.type === 'number' && typeof valor !== 'number') errores.push(`"${clave}" debe ser number`);
    if (prop.type === 'string' && typeof valor !== 'string') errores.push(`"${clave}" debe ser string`);
    if (prop.type === 'boolean' && typeof valor !== 'boolean') errores.push(`"${clave}" debe ser boolean`);
    if (prop.enum && !prop.enum.includes(valor)) errores.push(`"${clave}" debe ser uno de: ${prop.enum.join(', ')}`);
  }
  return errores;
}

async function initialize() {
  return {
    protocolVersion: PROTOCOL_VERSION,
    serverInfo: { name: 'sistema-toro-mcp', version: '1.0.0' },
    capabilities: { tools: {} }, // solo tools; sin resources/prompts en v1
    instructions: 'BI de solo lectura sobre el Sistema Toro (Toro Content Factory): consultas financieras, comerciales y operativas. Los montos consolidados están en GTQ (fiscalidad guatemalteca ya aplicada).',
  };
}

async function toolsList() {
  return {
    tools: listarTools().map(({ name, description, inputSchema }) => ({ name, description, inputSchema })),
  };
}

async function toolsCall(params, req) {
  const tool = obtenerTool(params?.name);
  if (!tool) throw new RpcError(ERRORES.INVALID_PARAMS, `Tool desconocida: ${params?.name}`);

  const args = params.arguments || {};
  const errores = validarArgs(tool.inputSchema, args);
  if (errores.length) throw new RpcError(ERRORES.INVALID_PARAMS, `Argumentos inválidos: ${errores.join('; ')}`);

  // ── Permisos (mismo camino que las rutas HTTP) ──
  let permisos = null;
  if (granularesActivos()) {
    permisos = await resolverPermisos(req.usuarioMcp);
    if (!permisos.admin) {
      const veredicto = verificarObjeto(permisos, tool.objeto, 'canRead');
      if (!veredicto.ok) throw new RpcError(ERRORES.PERMISO_DENEGADO, veredicto.error);
      // guard anti-spoof: pedir una empresa no asignada por argumento
      if (args.empresaId !== undefined && permisos.empresaIds && !permisos.empresaIds.includes(Number(args.empresaId))) {
        throw new RpcError(ERRORES.PERMISO_DENEGADO, 'No tenés acceso a los datos de esa empresa');
      }
    }
  }

  // ── Ejecución bajo el scope row-level (la extensión Prisma hace el resto) ──
  const ejecutar = () => tool.execute(args, { db: dbLectura, usuario: req.usuarioMcp });
  let datos = permisos && !permisos.admin && permisos.empresaIds
    ? await contextoPermisos.run({ empresaIds: permisos.empresaIds }, ejecutar)
    : await ejecutar();

  // ── Field-level: los campos financieros no salen del server ──
  if (permisos && !permisos.admin && permisos.restriccionFinanciera) {
    datos = limpiarFinanciero(datos);
  }

  return { content: [{ type: 'text', text: JSON.stringify(datos, null, 2) }] };
}

export const METODOS_MCP = {
  initialize,
  'tools/list': toolsList,
  'tools/call': toolsCall,
};
