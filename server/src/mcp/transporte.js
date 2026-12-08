// Transporte del MCP: POST /mcp con JSON-RPC 2.0 plano (sin SSE/streaming en
// v1 — consultas puntuales). Valida el sobre y despacha a los métodos del
// servidor; los errores respetan los códigos estándar de JSON-RPC.

export const ERRORES = Object.freeze({
  PARSE: -32700,
  INVALID_REQUEST: -32600,
  METHOD_NOT_FOUND: -32601,
  INVALID_PARAMS: -32602,
  INTERNAL: -32603,
  PERMISO_DENEGADO: -32001, // rango de aplicación (-32000..-32099)
});

export const rpcError = (id, code, message, data) => ({
  jsonrpc: '2.0', id: id ?? null, error: { code, message, ...(data !== undefined ? { data } : {}) },
});
export const rpcResultado = (id, result) => ({ jsonrpc: '2.0', id, result });

/**
 * Crea el handler Express del endpoint MCP.
 * @param {Record<string, (params: object, req: object) => Promise<object>>} metodos
 *   mapa method → función que devuelve el `result` (lanza {code, message} para errores RPC)
 */
export function crearHandlerMcp(metodos) {
  return async (req, res) => {
    const cuerpo = req.body;
    if (!cuerpo || typeof cuerpo !== 'object' || Array.isArray(cuerpo)) {
      return res.status(400).json(rpcError(null, ERRORES.INVALID_REQUEST, 'Se espera un objeto JSON-RPC 2.0'));
    }
    const { jsonrpc, method, params, id } = cuerpo;
    if (jsonrpc !== '2.0' || typeof method !== 'string') {
      return res.status(400).json(rpcError(id, ERRORES.INVALID_REQUEST, 'Sobre JSON-RPC inválido: se requiere jsonrpc "2.0" y method'));
    }
    const fn = metodos[method];
    if (!fn) {
      return res.json(rpcError(id, ERRORES.METHOD_NOT_FOUND, `Método no soportado: ${method}`));
    }
    try {
      const result = await fn(params || {}, req);
      return res.json(rpcResultado(id ?? null, result));
    } catch (e) {
      if (e && typeof e.code === 'number') {
        return res.json(rpcError(id, e.code, e.message, e.data));
      }
      console.error(`[mcp] error interno en ${method}:`, e.message);
      return res.json(rpcError(id, ERRORES.INTERNAL, 'Error interno del servidor MCP'));
    }
  };
}

/** Error tipado para lanzar desde los métodos/tools. */
export class RpcError extends Error {
  constructor(code, message, data) {
    super(message);
    this.code = code;
    this.data = data;
  }
}
