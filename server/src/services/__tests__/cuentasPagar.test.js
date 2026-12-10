// Cuentas por pagar (Fase 3A): estados, a6 (auto-aprobar) y a9 (pedir factura).
// Datos inventados; db falsas, sin base real.
import { describe, it, expect } from 'vitest';
import {
  autoAprobable, debePedirFactura, textoPedirFactura, reaprobarSiCambia, conDerivados,
  validarGasto, registrarGasto, aprobar, rechazar, pagar, anotarFactura, APROBADOR_AUTOMATICO,
} from '../cuentasPagar.js';
import { armarPendientes } from '../pendientes.js';
import autoAprobarRegla from '../../automatizaciones/reglas/auto-aprobar.js';
import pedirFacturaRegla from '../../automatizaciones/reglas/pedir-factura.js';
import aprobarGasto from '../../automatizaciones/acciones/aprobar-gasto.js';
import pedirFactura from '../../automatizaciones/acciones/pedir-factura.js';
import { aGT } from '../../automatizaciones/types.js';

const gt = (iso, hora = '15:00') => aGT(new Date(`${iso}T${hora}:00Z`)); // 9:00 GT
const d = (iso) => new Date(`${iso}T00:00:00Z`);
const gasto = (extra = {}) => ({
  id: 9, descripcion: 'Renta de equipo', monto: 800, moneda: 'GTQ', estadoPago: 'POR_APROBAR',
  numeroFactura: 'A-1', facturaPedida: false, fecha: d('2026-12-01'), fechaVencimiento: d('2026-12-15'),
  colaborador: { nombre: 'Proveedor Inventado', retieneIsr: true }, ...extra,
});

// db falsa mínima para las transiciones: un solo gasto en memoria
function dbDe(inicial) {
  const fila = { eliminado: false, ...inicial };
  const coincide = (where) => Object.entries(where).every(([k, v]) => {
    if (k === 'id') return fila.id === v;
    if (v && typeof v === 'object' && 'in' in v) return v.in.includes(fila[k]);
    if (v && typeof v === 'object' && 'not' in v) return fila[k] !== v.not;
    return k === 'monto' ? Number(fila[k]) === Number(v) : fila[k] === v; // Prisma acepta el Decimal como texto
  });
  return {
    fila,
    costo: {
      findFirst: async ({ where }) => (coincide(where) ? { ...fila } : null),
      updateMany: async ({ where, data }) => (coincide(where) ? (Object.assign(fila, data), { count: 1 }) : { count: 0 }),
      create: async ({ data }) => ({ id: 1, ...data }),
    },
    colaborador: { findFirst: async ({ where }) => (where.id === 3 ? { id: 3 } : null) },
    proyecto: { findFirst: async ({ where }) => (where.id === 5 ? { id: 5 } : null) },
  };
}

describe('a6 · auto-aprobación', () => {
  const cfg = { umbral: 1000, tipoCambio: 7.75 };
  it('con factura y bajo el umbral (incluido el borde) se aprueba sola', () => {
    expect(autoAprobable(gasto(), cfg)).toBe(true);
    expect(autoAprobable(gasto({ monto: 1000 }), cfg)).toBe(true);
    expect(autoAprobable(gasto({ monto: 1000.01 }), cfg)).toBe(false);
  });
  it('sin factura, ya aprobada o con umbral 0 no', () => {
    expect(autoAprobable(gasto({ numeroFactura: null }), cfg)).toBe(false);
    expect(autoAprobable(gasto({ numeroFactura: '  ' }), cfg)).toBe(false);
    expect(autoAprobable(gasto({ estadoPago: 'APROBADA' }), cfg)).toBe(false);
    expect(autoAprobable(gasto(), { ...cfg, umbral: 0 })).toBe(false);
  });
  it('los dólares se comparan convertidos a GTQ', () => {
    expect(autoAprobable(gasto({ monto: 129, moneda: 'USD' }), cfg)).toBe(true); // Q999.75
    expect(autoAprobable(gasto({ monto: 130, moneda: 'USD' }), cfg)).toBe(false); // Q1,007.50
  });
  it('la regla evalúa solo el gasto pedido y su periodo lleva el monto', async () => {
    let where;
    const db = { costo: { findMany: async (args) => { where = args.where; return [gasto({ id: 4 }), gasto({ id: 7, monto: 5000 })]; } } };
    const targets = await autoAprobarRegla.evaluar({ db, payload: { costoId: 4 }, deps: { umbral: 1000, tipoCambio: 7.75 } });
    expect(where.id).toBe(4);
    expect(targets).toEqual([expect.objectContaining({ entidadId: '4', periodo: 'aprobacion:GTQ800.00' })]);
    expect(await autoAprobarRegla.evaluar({ db, deps: { umbral: 0 } })).toEqual([]);
  });
  it('la acción no aprueba si alguien se adelantó o cambió el monto', async () => {
    const db = dbDe(gasto({ monto: 800 }));
    expect(await aprobarGasto({ db, payload: { costoId: 9, monto: 800, moneda: 'GTQ' } })).toEqual({ ok: true, silencioso: false });
    expect(db.fila).toMatchObject({ estadoPago: 'APROBADA', aprobadoPor: APROBADOR_AUTOMATICO });
    expect(await aprobarGasto({ db, payload: { costoId: 9, monto: 800, moneda: 'GTQ' } })).toEqual({ ok: true, silencioso: true });
  });
});

describe('a9 · pedir la factura', () => {
  it('a los 3 días (no antes) de un gasto abierto sin factura, una sola vez', () => {
    const sin = gasto({ numeroFactura: null });
    expect(debePedirFactura(sin, gt('2026-12-03'))).toBe(false);
    expect(debePedirFactura(sin, gt('2026-12-04'))).toBe(true);
    expect(debePedirFactura({ ...sin, facturaPedida: true }, gt('2026-12-04'))).toBe(false);
    expect(debePedirFactura({ ...sin, estadoPago: 'APROBADA' }, gt('2026-12-04'))).toBe(true);
    expect(debePedirFactura({ ...sin, estadoPago: 'RECHAZADA' }, gt('2026-12-04'))).toBe(false);
    expect(debePedirFactura(gasto(), gt('2026-12-20'))).toBe(false);
  });
  it('texto exacto del Backoffice', () => {
    expect(textoPedirFactura(gasto())).toBe('Hola, le saludamos de TORO Content Factory. Para programar el pago de «Renta de equipo» por Q800.00 necesitamos la factura. ¿Nos la puede enviar? Gracias.');
  });
  it('la regla prepara el mensaje al proveedor', async () => {
    const db = { costo: { findMany: async () => [gasto({ numeroFactura: null })] } };
    const [t] = await pedirFacturaRegla.evaluar({ db, ahora: gt('2026-12-04') });
    expect(t).toMatchObject({ entidadId: '9', periodo: 'factura', payload: { costoId: 9, mensaje: { tipo: 'PEDIR_FACTURA', entidadTipo: 'COSTO', canal: 'PROVEEDOR', para: 'Proveedor Inventado', clienteId: null } } });
  });
  it('la acción marca y crea el mensaje juntos; si ya llegó la factura no hace nada', async () => {
    const creados = [];
    const hacer = (fila) => {
      const tx = { ...dbDe(fila), mensajePreparado: { create: async ({ data }) => (creados.push(data), { id: creados.length }) } };
      return { tx, db: { $transaction: (fn) => fn(tx) } };
    };
    const a = hacer(gasto({ numeroFactura: null }));
    expect(await pedirFactura({ db: a.db, payload: { costoId: 9, mensaje: { texto: 'x' } } })).toEqual({ ok: true, mensajeId: 1 });
    expect(a.tx.fila.facturaPedida).toBe(true);
    const b = hacer(gasto({ numeroFactura: 'F-2' }));
    expect(await pedirFactura({ db: b.db, payload: { costoId: 9, mensaje: { texto: 'x' } } })).toEqual({ ok: true, silencioso: true });
    expect(creados).toHaveLength(1);
  });
});

describe('estados del gasto', () => {
  it('aprobar y rechazar solo desde «Por aprobar»', async () => {
    const db = dbDe(gasto());
    await expect(aprobar(db, 9, 'Gerencia')).resolves.toMatchObject({ estadoPago: 'APROBADA', aprobadoPor: 'Gerencia' });
    await expect(rechazar(db, 9, 'Gerencia')).rejects.toMatchObject({ status: 409 });
  });
  it('pagar exige aprobado y con factura; marca la fecha de pago', async () => {
    await expect(pagar(dbDe(gasto()), 9, gt('2026-12-10'))).rejects.toMatchObject({ status: 409, message: 'Solo se pagan gastos aprobados.' });
    await expect(pagar(dbDe(gasto({ estadoPago: 'APROBADA', numeroFactura: null })), 9, gt('2026-12-10')))
      .rejects.toMatchObject({ status: 409, message: 'Sin factura no se paga: registra la factura primero.' });
    const pagado = await pagar(dbDe(gasto({ estadoPago: 'APROBADA' })), 9, gt('2026-12-10', '23:30'));
    expect(pagado.estadoPago).toBe('PAGADA');
    expect(pagado.fechaPago.toISOString().slice(0, 10)).toBe('2026-12-10');
  });
  it('la factura se anota en gastos abiertos', async () => {
    await expect(anotarFactura(dbDe(gasto({ numeroFactura: null })), 9, ' F-77 ')).resolves.toMatchObject({ numeroFactura: 'F-77' });
    await expect(anotarFactura(dbDe(gasto({ estadoPago: 'PAGADA' })), 9, 'F-1')).rejects.toMatchObject({ status: 409 });
    await expect(anotarFactura(dbDe(gasto()), 9, '')).rejects.toMatchObject({ status: 400 });
    await expect(anotarFactura(dbDe(gasto()), 'abc', 'F-1')).rejects.toMatchObject({ status: 404 });
  });
  it('cambiar el monto de un gasto aprobado lo devuelve a «Por aprobar»', () => {
    const aprobado = gasto({ estadoPago: 'APROBADA' });
    expect(reaprobarSiCambia(aprobado, 900, 'GTQ')).toEqual({ estadoPago: 'POR_APROBAR', aprobadoPor: null });
    expect(reaprobarSiCambia(aprobado, 800, 'USD')).toEqual({ estadoPago: 'POR_APROBAR', aprobadoPor: null });
    expect(reaprobarSiCambia(aprobado, 800, 'GTQ')).toEqual({});
    expect(reaprobarSiCambia(gasto({ estadoPago: 'PAGADA' }), 900, 'GTQ')).toEqual({});
  });
  it('retención ISR informativa y vencido derivado', () => {
    const g = conDerivados(gasto({ monto: 1120 }), gt('2026-12-16'));
    expect(g).toMatchObject({ retencionIsr: 50, vencido: true });
    expect(conDerivados(gasto({ estadoPago: 'PAGADA' }), gt('2026-12-16')).vencido).toBe(false);
    expect(conDerivados(gasto({ colaborador: { retieneIsr: false } }), gt('2026-12-01')).retencionIsr).toBe(0);
  });
});

describe('registrar gasto', () => {
  const ok = { colaboradorId: 3, descripcion: ' Renta ', monto: '800.456', fechaVencimiento: '2026-12-20' };
  it('valida proveedor, concepto, total, moneda, proyecto y fecha', async () => {
    const db = dbDe({});
    await expect(validarGasto(db, { ...ok, colaboradorId: 99 })).rejects.toMatchObject({ status: 400, message: 'El proveedor no existe' });
    await expect(validarGasto(db, { ...ok, descripcion: '  ' })).rejects.toMatchObject({ status: 400 });
    await expect(validarGasto(db, { ...ok, monto: 0 })).rejects.toMatchObject({ status: 400 });
    await expect(validarGasto(db, { ...ok, moneda: 'EUR' })).rejects.toMatchObject({ status: 400 });
    await expect(validarGasto(db, { ...ok, proyectoId: 6 })).rejects.toMatchObject({ status: 400 });
    await expect(validarGasto(db, { ...ok, fechaVencimiento: '20/12/2026' })).rejects.toMatchObject({ status: 400 });
    await expect(validarGasto(db, { ...ok, proyectoId: 5 })).resolves.toMatchObject({ proyectoId: 5, descripcion: 'Renta', monto: 800.46, moneda: 'GTQ', numeroFactura: null });
  });
  it('nace «Por aprobar» con la fecha de hoy (día GT) y sin proyecto es gasto general', async () => {
    const datos = await validarGasto(dbDe({}), ok);
    const c = await registrarGasto(dbDe({}), datos, { empresaId: 1, ahora: gt('2026-12-10', '05:00') }); // 23:00 GT del 9
    expect(c).toMatchObject({ estadoPago: 'POR_APROBAR', tipo: 'FIJO', periodicidad: 'UNICA' });
    expect(c.fecha.toISOString().slice(0, 10)).toBe('2026-12-09');
  });
});

describe('Bandeja', () => {
  it('los gastos por aprobar son prioridad media y van a Aprobaciones (capacidad aprobar)', () => {
    const lista = armarPendientes({ gastosPorAprobar: [gasto({ numeroFactura: null })], ahora: gt('2026-12-10') });
    const item = lista.find((i) => i.id === 'gasto:9');
    expect(item).toMatchObject({ prioridad: 'media', tipo: 'Gasto', titulo: 'Aprobar Q800.00 a Proveedor Inventado', accion: { capacidad: 'aprobar', a: '/aprobaciones' } });
    expect(item.detalle).toContain('sin factura');
  });
});
