// Importación del Backoffice (Fase 6): lectura y traducción con datos INVENTADOS.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
// node:sqlite solo existe con prefijo y Vite no lo reconoce como módulo nativo
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
import { leerFuente, leerManifiesto, TABLAS } from '../fuente.js';
import { importarBackoffice } from '../importar.js';
import * as T from '../transformar.js';
import { textoReporte } from '../reporte.js';

describe('fuente', () => {
  let dir;
  let ruta;
  beforeAll(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'toro-import-'));
    ruta = path.join(dir, 'toro.db');
    const db = new DatabaseSync(ruta);
    db.exec(`
      CREATE TABLE clientes (id TEXT PRIMARY KEY, nombre TEXT, contenido TEXT);
      CREATE TABLE cxc (id TEXT PRIMARY KEY, cliente TEXT, rem TEXT);
      CREATE TABLE usuarios (id INTEGER PRIMARY KEY, usuario TEXT, nombre TEXT, rol TEXT, hash TEXT, sal TEXT, activo INTEGER, creado TEXT);
      CREATE TABLE sesiones (token TEXT PRIMARY KEY, usuario INTEGER, expira REAL);
      INSERT INTO clientes VALUES ('c1', 'Café Inventado', '[["Reels", 4]]');
      INSERT INTO cxc VALUES ('1', 'c1', '[-3, 0]');
      INSERT INTO usuarios VALUES (1, 'ana', 'Ana', 'gerencia', 'HASH-SECRETO', 'SAL', 1, '2026-01-01');
      INSERT INTO sesiones VALUES ('TOKEN-SECRETO', 1, 0);
    `);
    db.close();
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('lee las tablas, parsea las columnas JSON y no trae hashes ni sesiones', () => {
    const f = leerFuente(ruta);
    expect(f.tablas.clientes[0].contenido).toEqual([['Reels', 4]]);
    expect(f.tablas.cxc[0].rem).toEqual([-3, 0]);
    expect(f.tablas.recurrentes).toEqual([]); // tabla que no existe = vacía
    expect(f.conteos).toMatchObject({ clientes: 1, cxc: 1, usuarios: 1, sesiones: 1 });
    expect(JSON.stringify(f)).not.toMatch(/HASH-SECRETO|SAL|TOKEN-SECRETO/);
  });

  it('abre el archivo en solo lectura', () => {
    const f = leerFuente(ruta);
    expect(f.usuarios[0]).toEqual({ id: 1, usuario: 'ana', nombre: 'Ana', rol: 'gerencia', activo: 1, creado: '2026-01-01' });
    const db = new DatabaseSync(ruta, { readOnly: true });
    expect(() => db.exec("INSERT INTO clientes VALUES ('c2', 'x', '[]')")).toThrow();
    db.close();
  });

  it('lee los conteos del manifiesto', () => {
    const texto = 'MANIFIESTO\n\nFILAS POR TABLA (verificado)\n  alertas      0\n  cxc         12\n  TOTAL       12\n\nCOLUMNAS\n  otra 3\n';
    expect(leerManifiesto(texto)).toEqual({ alertas: 0, cxc: 12 });
  });
});

describe('cobros desde eventos', () => {
  it('parsea monto, forma y referencia del texto del Backoffice', () => {
    expect(T.parsearCobro('Cobro Q4,250.00 · Transferencia BI doc. 123 · nota')).toEqual({ monto: 4250, forma: 'Transferencia', referencia: 'BI doc. 123 · nota' });
    expect(T.parsearCobro('Cobro Q500.00 · Depósito')).toEqual({ monto: 500, forma: 'Depósito', referencia: null });
    expect(T.parsearCobro('Cobro Q1,000.50 · conciliación banco')).toEqual({ monto: 1000.5, forma: 'No registrada', referencia: 'conciliación banco' });
    expect(T.parsearCobro('Cobro Q10.00')).toEqual({ monto: 10, forma: 'No registrada', referencia: null });
    expect(T.parsearCobro('Cobro -Q10.00 · x')).toBeNull();
    expect(T.parsearCobro('Creada: fee recurrente R-1')).toBeNull();
  });

  const eventos = [
    { id: 1, entidad: 'cxc', ref: '7', fecha: '2026-03-02', texto: 'Creada: fee recurrente R-1' },
    { id: 2, entidad: 'cxc', ref: '7', fecha: '2026-03-05', texto: 'Cobro Q600.00 · Transferencia ref 1' },
    { id: 3, entidad: 'cxc', ref: '7', fecha: '2026-03-09', texto: 'Cobro Q300.00 · Efectivo' },
    { id: 4, entidad: 'cxc', ref: '8', fecha: '2026-03-09', texto: 'Cobro Q99.00 · Efectivo' },
  ];

  it('reconstruye los cobros de la cuenta y cuadran con lo cobrado', () => {
    const r = T.cobrosDeCuenta({ id: '7', cobrado: 900, emision: '2026-03-02' }, eventos);
    expect(r.cobros.map((c) => [c.eventoId, c.monto, c.forma])).toEqual([[2, 600, 'Transferencia'], [3, 300, 'Efectivo']]);
    expect(r.cobros[1].fecha.toISOString()).toBe('2026-03-09T00:00:00.000Z');
    expect(r.ajuste).toBeNull();
    expect(r.exceso).toBe(0);
  });

  it('si el historial no alcanza, agrega un ajuste por la diferencia', () => {
    const r = T.cobrosDeCuenta({ id: '7', cobrado: 1000, emision: '2026-03-02' }, eventos);
    expect(r.ajuste.monto).toBe(100);
    expect(r.ajuste.fecha.toISOString().slice(0, 10)).toBe('2026-03-09');
    const sinEventos = T.cobrosDeCuenta({ id: '9', cobrado: 50, emision: '2026-03-02' }, eventos);
    expect(sinEventos.ajuste).toEqual({ monto: 50, fecha: new Date('2026-03-02T00:00:00Z') });
  });

  it('si el historial se pasa, recorta al cobrado y reporta el exceso', () => {
    const r = T.cobrosDeCuenta({ id: '7', cobrado: 700, emision: '2026-03-02' }, eventos);
    expect(r.cobros.map((c) => c.monto)).toEqual([600, 100]);
    expect(r.exceso).toBe(200);
    expect(r.ajuste).toBeNull();
  });

  it('el historial va a una nota con el N.º del Backoffice y sin los recordatorios', () => {
    const texto = T.historialDeCuenta({ id: '7' }, [...eventos, { id: 5, entidad: 'cxc', ref: '7', fecha: '2026-03-06', texto: 'Recordatorio (3 días antes) listo' }]);
    expect(texto.split('\n')).toEqual([
      'Historial del Backoffice · cuenta N.º 7',
      '· 2026-03-02 — Creada: fee recurrente R-1',
      '· 2026-03-05 — Cobro Q600.00 · Transferencia ref 1',
      '· 2026-03-09 — Cobro Q300.00 · Efectivo',
    ]);
  });
});

describe('traducción de filas', () => {
  it('cliente: preferencia, crédito, contenido, colores y estilo', () => {
    const c = T.mapCliente({
      id: 'c1', nombre: ' Café Inventado ', nit: '', factura: 'Sí', credito: 0, paquete: '4 reels',
      contenido: [['Reels', 4], ['Posts', '8']], nota: 'Falta NIT', notaOk: 0, ig: '@cafe', c1: '#AABBCC', c2: 'rojo', c3: '', estilo: 'Minimal',
    });
    expect(c).toMatchObject({
      nombre: 'Café Inventado', nit: null, preferenciaFactura: 'SI', diasCredito: null, paquete: '4 reels',
      contenidoMensual: [{ tipo: 'Reels', cantidad: 4 }, { tipo: 'Posts', cantidad: 8 }],
      notaPendiente: 'Falta NIT', notaResuelta: false, instagram: '@cafe', colorMarca1: '#aabbcc', colorMarca2: null, estiloCobro: 'MINIMAL',
    });
    expect(T.mapCliente({ factura: 'No', credito: 15 })).toMatchObject({ preferenciaFactura: 'NO', diasCredito: 15 });
    expect(T.mapCliente({ factura: 'Por confirmar', credito: 5 }).preferenciaFactura).toBe('POR_CONFIRMAR');
    expect(T.avisoCreditoCero({ credito: 0 })).toBe(true);
  });

  it('gasto fijo: «sf» es sin fecha, y varios días se reducen al primero', () => {
    const desde = new Date('2026-03-01T00:00:00Z');
    expect(T.mapFijo({ id: 'x1', n: 'Internet', monto: 300, mon: 'GTQ', dias: [6], sf: 0 }, { proveedorId: 3, desde }))
      .toMatchObject({ nombre: 'Internet', proveedorId: 3, monto: 300, moneda: 'GTQ', diaPago: 6, desde });
    expect(T.mapFijo({ n: 'Software', monto: 20, mon: 'USD', dias: [1], sf: 1 }, { desde }).diaPago).toBeNull();
    expect(T.mapFijo({ n: 'Dos pagos', monto: 10, mon: 'GTQ', dias: [5, 20], sf: 0 }, { desde }).diaPago).toBe(5);
    expect(T.avisoVariosDias({ dias: [5, 20] })).toBe(true);
  });

  it('fee: recurrente con ancla en el inicio, pausado si no está activo', () => {
    const f = T.mapFee({ concepto: 'Fee mensual', monto: 1000, inicio: '2026-01-15', prox: '2026-04-15', activo: 1, reemb: 0 }, { clienteId: 4 });
    expect(f).toMatchObject({ clienteId: 4, tipo: 'RECURRENTE', valorTotal: 1000, estado: 'ACTIVO', esReembolso: false });
    expect(f.fechaInicio.toISOString().slice(0, 10)).toBe('2026-01-15');
    expect(f.proximoCobro.toISOString().slice(0, 10)).toBe('2026-04-15');
    const p = T.mapFee({ concepto: 'Pauta', monto: 50, inicio: '', prox: '2026-05-01', activo: 0, reemb: 1 }, { clienteId: 4 });
    expect(p).toMatchObject({ estado: 'PAUSADO', esReembolso: true });
    expect(p.fechaInicio.toISOString().slice(0, 10)).toBe('2026-05-01');
  });

  it('ingreso mensual del Backoffice: activos, sin reembolsos, ya arrancados', () => {
    const r = [
      { monto: 1000, inicio: '2026-01-01', prox: '2026-04-01', activo: 1, reemb: 0 },
      { monto: 500, inicio: '2026-01-01', prox: '2026-04-01', activo: 1, reemb: 1 },
      { monto: 300, inicio: '2026-05-01', prox: '2026-05-01', activo: 1, reemb: 0 },
      { monto: 200, inicio: '', prox: '2026-03-01', activo: 1, reemb: 0 },
      { monto: 900, inicio: '2026-01-01', prox: '2026-04-01', activo: 0, reemb: 0 },
    ];
    expect(T.ingresoMensualBackoffice(r, '2026-03-20')).toBe(1200);
  });

  it('cuenta por cobrar: periodo del fee, factura y origen', () => {
    expect(T.feeDeCuenta({ origen: 'fee recurrente R-12' })).toBe('R-12');
    expect(T.feeDeCuenta({ origen: 'cuota única' })).toBeNull();
    expect(T.periodoDeCuenta({ concepto: 'Fee mensual — marzo 2026', emision: '2026-04-02' })).toBe('2026-03');
    expect(T.periodoDeCuenta({ concepto: 'Fee — Diciembre 2025', emision: '2026-01-03' })).toBe('2025-12');
    expect(T.periodoDeCuenta({ concepto: 'Sin mes', emision: '2026-04-02' })).toBe('2026-04');

    const fee = T.mapCuenta({ id: '3', concepto: 'Fee — marzo 2026', fel: 'Sin factura', sinFac: 1, emision: '2026-03-01', vence: '2026-03-06', total: 1120, base: 0 },
      { proyectoId: 9, periodo: '2026-03', esFee: true, reembolso: false });
    expect(fee).toMatchObject({ proyectoId: 9, numero: 0, monto: 1120, numeroFactura: null, sinFactura: true, origen: 'FEE_RECURRENTE', periodo: '2026-03', base: null });
    expect(fee.fechaVencimiento.toISOString().slice(0, 10)).toBe('2026-03-06');

    const unica = T.mapCuenta({ id: '4', concepto: 'Producción', fel: 'A-123', facOk: 1, facFecha: '2026-03-03', masIva: 1, base: 1000, emision: '2026-03-01', vence: '2026-03-06', total: 1120 },
      { proyectoId: 10 });
    expect(unica).toMatchObject({ numero: 1, numeroFactura: 'A-123', facturaEmitida: true, masIva: true, base: 1000, origen: 'IMPORTACION', periodo: null });
    expect(T.proyectoDeCuentaUnica({ id: '4', concepto: 'Producción', total: 1120, emision: '2026-03-01' }, { clienteId: 2 }))
      .toMatchObject({ clienteId: 2, tipo: 'PROYECTO', valorTotal: 1120, estado: 'TERMINADO' });
  });

  it('cuenta por pagar: estado, aprobación, pago y dólares', () => {
    const eventos = [
      { id: 1, entidad: 'cxp', ref: 'G-1', fecha: '2026-03-01', texto: 'Aprobado por Ana' },
      { id: 2, entidad: 'cxp', ref: 'G-1', fecha: '2026-03-04', texto: 'Pagada · transferencia' },
    ];
    const pagado = T.mapGasto({ id: 'G-1', concepto: 'Edición', factura: 'F-1', fecha: '2026-02-27', vence: '2026-03-10', total: 800, estado: 'Pagada', pagado: 800 },
      { colaboradorId: 5, tipoCambio: 7.7, eventos });
    expect(pagado).toMatchObject({ colaboradorId: 5, estadoPago: 'PAGADA', aprobadoPor: 'Ana', numeroFactura: 'F-1', tipo: 'FIJO' });
    expect(pagado.fechaPago.toISOString().slice(0, 10)).toBe('2026-03-04');

    const fijo = T.mapGasto({ id: 'G-2', concepto: 'Software — marzo 2026', factura: 'Recurrente', fecha: '2026-03-01', vence: '2026-03-01', total: 154, estado: 'Aprobada', fijo: 'x8', mes: '2026-03' },
      { colaboradorId: 6, gastoFijoId: 2, fijo: { mon: 'USD', monto: 20 }, tipoCambio: 7.7 });
    expect(fijo).toMatchObject({ estadoPago: 'APROBADA', aprobadoPor: 'Gasto fijo presupuestado', gastoFijoId: 2, mes: '2026-03', montoOriginal: 20, monedaOriginal: 'USD', tipoCambioAplicado: 7.7, fechaPago: null });

    expect(T.mapGasto({ id: 'G-3', total: 50, estado: 'Por aprobar' }, { colaboradorId: 1, proyectoId: 3, tipoCambio: 7.7 }))
      .toMatchObject({ estadoPago: 'POR_APROBAR', aprobadoPor: null, tipo: 'DIRECTO' });
    const auto = T.mapGasto({ id: 'G-4', total: 50, estado: 'Aprobada' }, { colaboradorId: 1, tipoCambio: 7.7, eventos: [{ id: 3, entidad: 'cxp', ref: 'G-4', fecha: '2026-03-01', texto: 'Aprobado automáticamente (bajo umbral)' }] });
    expect(auto.aprobadoPor).toBe('Automático (bajo umbral)');
  });

  it('mensaje: destino, tipo, canal y hora de envío de Guatemala', () => {
    expect(T.destinoDeMensaje({ ref: '4', canal: 'correo', etapa: '-3' })).toEqual({ tabla: 'cxc', entidadTipo: 'FACTURA' });
    expect(T.destinoDeMensaje({ ref: 'G-2', canal: 'proveedor', etapa: '' })).toEqual({ tabla: 'cxp', entidadTipo: 'COSTO' });
    expect(T.destinoDeMensaje({ ref: 'c1', canal: 'correo', etapa: 'estado' })).toEqual({ tabla: 'clientes', entidadTipo: 'CLIENTE' });

    const m = T.mapMensaje({ para: 'Ana', canal: 'WhatsApp + correo', etapa: '7', texto: 'Hola', creado: '2026-03-05', enviado: '2026-03-05 20:47' },
      { entidadTipo: 'FACTURA', entidadId: 11, clienteId: 2 });
    expect(m).toMatchObject({ tipo: 'RECORDATORIO', canal: 'WHATSAPP_CORREO', etapa: '7', creadoPor: 'Sistema', enviadoPor: 'Backoffice' });
    expect(m.enviadoEn.toISOString()).toBe('2026-03-06T02:47:00.000Z');
    expect(T.mapMensaje({ canal: 'WhatsApp', etapa: 'manual', creado: '2026-03-05', enviado: '' }, { entidadTipo: 'FACTURA', entidadId: 1 }))
      .toMatchObject({ tipo: 'MANUAL', canal: 'WHATSAPP', creadoPor: 'Backoffice', enviadoEn: null });
    expect(T.mapMensaje({ canal: 'proveedor', etapa: '' }, { entidadTipo: 'COSTO', entidadId: 1 }).tipo).toBe('PEDIR_FACTURA');
  });

  it('cuenta bancaria: datos de depósito de cfg y saldo 0 = sin capturar', () => {
    const cfg = { banco: '"BANCO INVENTADO"', cuentaTipo: '"MONETARIA"', cuentaNum: '"000-111"', cuentaNombre: '"Toro Prueba"' };
    expect(T.mapCuentaBancaria({ nombre: 'Principal', saldo: 0 }, cfg)).toEqual({
      nombre: 'Principal', banco: 'BANCO INVENTADO', tipo: 'Monetaria', numero: '000-111', aNombreDe: 'Toro Prueba', moneda: 'GTQ',
    });
    expect(T.mapCuentaBancaria({ nombre: 'P', saldo: 1500.5 }, {}).saldo).toBe(1500.5);
    expect(T.valorCfg('1500')).toBe('1500');
    expect(T.valorCfg('"texto"')).toBe('texto');
  });

  it('fechas: día en UTC y hora de Guatemala', () => {
    expect(T.fechaDia('2026-03-05').toISOString()).toBe('2026-03-05T00:00:00.000Z');
    expect(T.fechaDia('')).toBeNull();
    expect(T.fechaHoraGT('2026-03-05 23:30').toISOString()).toBe('2026-03-06T05:30:00.000Z');
  });

  it('la huella no depende del orden de las claves y sí de los valores', () => {
    const a = T.huella({ x: 1, y: new Date('2026-01-01T00:00:00Z'), z: [1, { b: 2, a: 1 }] });
    expect(T.huella({ z: [1, { a: 1, b: 2 }], y: new Date('2026-01-01T00:00:00Z'), x: 1 })).toBe(a);
    expect(T.huella({ x: 2, y: new Date('2026-01-01T00:00:00Z'), z: [1, { a: 1, b: 2 }] })).not.toBe(a);
  });
});

describe('reporte', () => {
  it('lista verificación, avisos y cambios', () => {
    const texto = textoReporte({
      modo: 'simulacro', totalCambios: 1, entidades: { clientes: { crear: 1, igual: 2 } },
      cambios: [{ accion: 'crear', tabla: 'clientes', etiqueta: 'Cliente Café Inventado' }],
      avisos: ['Un aviso'], errores: [], pendientes: ['Invitar a Ana'],
      verificacion: { ok: false, hoy: '2026-03-20', fallidos: 1, checks: [{ nombre: 'Por cobrar', backoffice: 10.5, sistema: 12, ok: false }] },
    });
    expect(texto).toContain('SIMULACRO');
    expect(texto).toContain('clientes: 1 crear, 2 igual');
    expect(texto).toContain('✗ Por cobrar: Backoffice 10.50 · Sistema Toro 12');
    expect(texto).toContain('Crear · Cliente Café Inventado');
    expect(texto).toContain('Invitar a Ana');
  });
});

describe('confirmar o deshacer', () => {
  // db falsa: cualquier modelo responde vacío y $transaction registra si confirmó o deshizo
  function dbFalsa() {
    const estado = { confirmo: 0, deshizo: 0, escrituras: [] };
    const vacio = { findMany: [], findFirst: null, findUnique: null, count: 0, aggregate: { _sum: {} }, groupBy: [] };
    const modelo = (nombre) => new Proxy({}, {
      get: (_, op) => async (args) => {
        if (op in vacio) return vacio[op];
        estado.escrituras.push(`${nombre}.${String(op)}`);
        return { id: 1, count: 0, ...(args?.data || {}) };
      },
    });
    const tx = new Proxy({}, { get: (_, m) => modelo(String(m)) });
    const db = {
      async $transaction(fn) {
        try { const r = await fn(tx); estado.confirmo++; return r; } catch (e) { estado.deshizo++; throw e; }
      },
    };
    return { db, estado };
  }
  const fuente = { tablas: Object.fromEntries(TABLAS.map((t) => [t, []])), usuarios: [] };
  const correr = (aplicar, ok) => {
    const { db, estado } = dbFalsa();
    const verificar = async () => ({ ok, hoy: '2026-03-20', fallidos: ok ? 0 : 1, checks: [{ nombre: 'Por cobrar', backoffice: 10, sistema: ok ? 10 : 12, ok }] });
    return importarBackoffice(db, fuente, { aplicar, ahora: new Date('2026-03-20T12:00:00Z'), deps: { empresaId: 1, r2: false, verificar } })
      .then(({ reporte }) => ({ reporte, estado }));
  };

  it('con --aplicar y una verificación que no cuadra, deshace todo y lo reporta', async () => {
    const { reporte, estado } = await correr(true, false);
    expect(estado).toMatchObject({ confirmo: 0, deshizo: 1 });
    expect(reporte).toMatchObject({ modo: 'real', rechazada: true, confirmada: false });
    expect(textoReporte(reporte)).toContain('RECHAZADA');
  });

  it('con --aplicar y todo cuadrado, confirma', async () => {
    const { reporte, estado } = await correr(true, true);
    expect(estado).toMatchObject({ confirmo: 1, deshizo: 0 });
    expect(reporte.confirmada).toBe(true);
    expect(reporte.rechazada).toBeUndefined();
  });

  it('el simulacro deshace siempre, aunque cuadre', async () => {
    const { reporte, estado } = await correr(false, true);
    expect(estado).toMatchObject({ confirmo: 0, deshizo: 1 });
    expect(reporte.confirmada).toBe(false);
  });
});
