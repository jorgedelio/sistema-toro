// Registry de tools MCP (mismo patrón que automatizaciones/registry.js):
// tool declarativa { name, description, inputSchema, objeto, execute }, un Map
// las lista y despacha por nombre. Agregar una consulta = una tool registrada.
//
// SOLO LECTURA v1, impuesto estructuralmente: el registry exige `objeto`
// (para el object-level) y las tools reciben únicamente el proxy dbLectura
// (sin create/update/delete). No hay vía para registrar efectos de escritura.

/** @type {Map<string, {name:string, description:string, inputSchema:object, objeto:string, execute:Function}>} */
const tools = new Map();

export function registrarTool(tool) {
  for (const campo of ['name', 'description', 'inputSchema', 'objeto', 'execute']) {
    if (!tool?.[campo]) throw new Error(`Tool MCP inválida: falta "${campo}" (${tool?.name || 'sin nombre'})`);
  }
  if (tools.has(tool.name)) throw new Error(`Tool MCP duplicada: ${tool.name}`);
  tools.set(tool.name, tool);
}

export const obtenerTool = (name) => tools.get(name);
export const listarTools = () => [...tools.values()];

// Solo para tests
export function _limpiarToolsMcp() { tools.clear(); }
