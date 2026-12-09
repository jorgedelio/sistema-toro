// Tests del servidor MCP: sobre JSON-RPC, registry, validador, solo-lectura
// estructural y formato de errores. La verificación de permisos end-to-end
// (row/field-level por curl) se hace en vivo — acá lo unitario.
import { describe, it, expect, vi } from 'vitest';
import { crearHandlerMcp, rpcError, rpcResultado, RpcError, ERRORES } from '../transporte.js';
import { registrarTool, obtenerTool, listarTools, _limpiarToolsMcp } from '../registry.js';
import { validarArgs } from '../servidor.js';
import { dbLectura } from '../db-lectura.js';

// mini res de Express
const resFalsa = () => {
  const r = { codigo: 200, cuerpo: null };
  r.status = (c) => { r.codigo = c; return r; };
  r.json = (b) => { r.cuerpo = b; return r; };
  return r;
};

describe('transporte JSON-RPC 2.0', () => {
  const handler = crearHandlerMcp({
    ok: async () => ({ hola: 'mundo' }),
    falla: async () => { throw new RpcError(ERRORES.PERMISO_DENEGADO, 'sin permiso'); },
    explota: async () => { throw new Error('detalle interno que NO debe filtrarse'); },
  });

  it('sobre inválido → -32600', async () => {
    const res = resFalsa();
    await handler({ body: { method: 'ok' } }, res); // sin jsonrpc
    expect(res.cuerpo.error.code).toBe(ERRORES.INVALID_REQUEST);
  });

  it('método inexistente → -32601 con id preservado', async () => {
    const res = resFalsa();
    await handler({ body: { jsonrpc: '2.0', method: 'noExiste', id: 7 } }, res);
    expect(res.cuerpo.error.code).toBe(ERRORES.METHOD_NOT_FOUND);
    expect(res.cuerpo.id).toBe(7);
  });

  it('método ok → result con sobre correcto', async () => {
    const res = resFalsa();
    await handler({ body: { jsonrpc: '2.0', method: 'ok', id: 1 } }, res);
    expect(res.cuerpo).toEqual({ jsonrpc: '2.0', id: 1, result: { hola: 'mundo' } });
  });

  it('RpcError tipado → code de aplicación; Error genérico → -32603 sin filtrar detalle', async () => {
    const res1 = resFalsa();
    await handler({ body: { jsonrpc: '2.0', method: 'falla', id: 2 } }, res1);
    expect(res1.cuerpo.error.code).toBe(ERRORES.PERMISO_DENEGADO);

    const res2 = resFalsa();
    await handler({ body: { jsonrpc: '2.0', method: 'explota', id: 3 } }, res2);
    expect(res2.cuerpo.error.code).toBe(ERRORES.INTERNAL);
    expect(res2.cuerpo.error.message).not.toContain('detalle interno');
  });
});

describe('registry de tools', () => {
  it('exige objeto (object-level) y rechaza duplicadas', () => {
    _limpiarToolsMcp();
    const base = { name: 't1', description: 'x', inputSchema: { type: 'object' }, execute: () => {} };
    expect(() => registrarTool(base)).toThrow(/objeto/); // sin objeto → no se registra
    registrarTool({ ...base, objeto: 'bi' });
    expect(() => registrarTool({ ...base, objeto: 'bi' })).toThrow(/duplicada/);
    expect(listarTools()).toHaveLength(1);
    expect(obtenerTool('t1').objeto).toBe('bi');
    _limpiarToolsMcp();
  });
});

describe('validador de inputSchema (a mano)', () => {
  const schema = {
    type: 'object',
    properties: { anio: { type: 'number' }, estado: { type: 'string', enum: ['A', 'B'] } },
    required: ['anio'],
  };

  it('required, tipos, enum y argumentos desconocidos', () => {
    expect(validarArgs(schema, { anio: 2026 })).toEqual([]);
    expect(validarArgs(schema, {}).join()).toContain('anio');
    expect(validarArgs(schema, { anio: '2026' }).join()).toContain('number');
    expect(validarArgs(schema, { anio: 2026, estado: 'C' }).join()).toContain('uno de');
    expect(validarArgs(schema, { anio: 2026, otro: 1 }).join()).toContain('desconocido');
  });

  it('empresa única: ninguna tool acepta empresaId (se rechaza explícito, no se ignora)', async () => {
    const { TOOLS_FINANCIERAS } = await import('../tools/financieras.js');
    for (const tool of TOOLS_FINANCIERAS) {
      expect(tool.inputSchema.properties.empresaId).toBeUndefined();
      expect(validarArgs(tool.inputSchema, { empresaId: 1 }).join()).toContain('desconocido');
    }
  });
});

describe('solo lectura estructural (dbLectura)', () => {
  it('las operaciones de escritura NI EXISTEN en el proxy', () => {
    expect(dbLectura.cuotaPago.create).toBeUndefined();
    expect(dbLectura.cuotaPago.update).toBeUndefined();
    expect(dbLectura.cuotaPago.delete).toBeUndefined();
    expect(dbLectura.cuotaPago.upsert).toBeUndefined();
    expect(dbLectura.cuotaPago.deleteMany).toBeUndefined();
    expect(typeof dbLectura.cuotaPago.findMany).toBe('function');
    expect(typeof dbLectura.proyecto.count).toBe('function');
  });

  it('sin acceso a APIs peligrosas del cliente ($queryRaw, $executeRaw)', () => {
    expect(dbLectura.$queryRaw).toBeUndefined();
    expect(dbLectura.$executeRaw).toBeUndefined();
    expect(dbLectura.$transaction).toBeUndefined();
  });

  it('ninguna tool registrada usa escritura (auditoría del código fuente)', async () => {
    await import('../tools/index.js');
    const fuentes = listarTools().map((t) => t.execute.toString()).join('\n');
    for (const op of ['.create(', '.update(', '.delete(', '.upsert(', 'executeRaw', 'queryRaw']) {
      expect(fuentes).not.toContain(op);
    }
    expect(listarTools()).toHaveLength(10);
  });
});
