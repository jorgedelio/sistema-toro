// Tesorería (Fase 4): conciliación a7 (con D6 b/c), flujo de 8 semanas
// (caso calculado a mano), a8, caja-umbral (D9) y Bandeja. Datos inventados.
import { describe, it, expect } from 'vitest';
import {
  normalizar, decidirIngreso, decidirEgreso, proyectarFlujo, semanaBajoMinimo, entradasDeFees, salidasDeFijos,
  saldoBancos, textoPagoSinAprobacion, validarMovimiento, ALERTAS,
} from '../tesoreria.js';
import { armarPendientes } from '../pendientes.js';
import flujoRegla from '../../automatizaciones/reglas/flujo-caja-8-semanas.js';
import cajaUmbral from '../../automatizaciones/reglas/caja-umbral.js';
import crearAlerta from '../../automatizaciones/acciones/crear-alerta.js';
import { aGT, DIA_MS } from '../../automatizaciones/types.js';

const dia = (iso) => Math.floor(new Date(`${iso}T00:00:00Z`).getTime() / DIA_MS);
const f = (iso) => new Date(`${iso}T00:00:00Z`);
const gt = (iso, hora = '15:00') => aGT(new Date(`${iso}T${hora}:00Z`));

describe('a7 · ingresos', () => {
  const cuenta = (id, cliente, saldo, moneda = 'GTQ') => ({ id, saldo, moneda, cliente: { id, nombre: cliente } });
  it('mismo monto y el nombre del cliente en la descripción: se cobra', () => {
    const d = decidirIngreso({ monto: 1500, moneda: 'GTQ', descripcion: 'DEP TRANSF CAFE PERGAMINO SA' },
      [cuenta(1, 'Otra Marca', 1500), cuenta(2, 'Café Pergamino', 1500)]);
    expect(d).toMatchObject({ tipo: 'cobrar', cuota: { id: 2 } });
  });
  it('D6b: varias candidatas sin nombre quedan todas para elegir (ya no la primera)', () => {
    const d = decidirIngreso({ monto: 1500, moneda: 'GTQ', descripcion: 'TRANSFERENCIA 99812' },
      [cuenta(1, 'Norte', 1500), cuenta(2, 'Sur', 1500), cuenta(3, 'Este', 900)]);
    expect(d.tipo).toBe('sugerir');
    expect(d.candidatas.map((c) => c.id)).toEqual([1, 2]);
  });
  it('otra moneda o monto: sin coincidencia', () => {
    expect(decidirIngreso({ monto: 1500, moneda: 'USD', descripcion: 'A' }, [cuenta(1, 'A', 1500)]).tipo).toBe('sin');
    expect(decidirIngreso({ monto: 1499.99, moneda: 'GTQ', descripcion: 'A' }, [cuenta(1, 'A', 1500)]).tipo).toBe('sin');
  });
  it('normaliza acentos, mayúsculas y espacios', () => expect(normalizar('  Café   PERGAMINO ')).toBe('cafe pergamino'));
});

describe('a7 · egresos', () => {
  const gasto = (id, estadoPago, monto, numeroFactura = null) => ({ id, estadoPago, monto, moneda: 'GTQ', numeroFactura, descripcion: 'Edición', colaborador: { nombre: 'Estudio Uno' } });
  it('aprobado con factura y mismo monto: se paga', () => {
    expect(decidirEgreso({ monto: -800, moneda: 'GTQ' }, [gasto(1, 'POR_APROBAR', 800), gasto(2, 'APROBADA', 800, 'F-1')]))
      .toMatchObject({ tipo: 'pagar', gasto: { id: 2 } });
  });
  it('D6c: aprobado sin factura se concilia pero no se paga', () => {
    expect(decidirEgreso({ monto: -800, moneda: 'GTQ' }, [gasto(2, 'APROBADA', 800)])).toMatchObject({ tipo: 'sinFactura', gasto: { id: 2 } });
  });
  it('por aprobar con el mismo total: alerta de pago sin aprobación', () => {
    const d = decidirEgreso({ monto: -800, moneda: 'GTQ' }, [gasto(1, 'POR_APROBAR', 800)]);
    expect(d.tipo).toBe('alerta');
    expect(textoPagoSinAprobacion(d.gasto)).toBe('Salieron Q800.00 del banco hacia Estudio Uno (gasto N.º 1: Edición) sin tu aprobación');
  });
  it('nada coincide: sin', () => expect(decidirEgreso({ monto: -10, moneda: 'GTQ' }, [gasto(1, 'APROBADA', 800, 'F')]).tipo).toBe('sin'));
  it('valida el movimiento: monto distinto de cero, descripción y cuenta', () => {
    expect(() => validarMovimiento({ cuentaId: 1, descripcion: 'x', monto: 0, fecha: '2026-12-10' })).toThrow('El monto no puede ser cero.');
    expect(() => validarMovimiento({ cuentaId: 1, descripcion: ' ', monto: 5, fecha: '2026-12-10' })).toThrow(/descripción/);
    expect(() => validarMovimiento({ descripcion: 'x', monto: 5, fecha: '2026-12-10' })).toThrow(/cuenta/);
    expect(validarMovimiento({ cuentaId: '2', descripcion: ' Comisión ', monto: '-12.346', fecha: '2026-12-10' })).toMatchObject({ cuentaId: 2, descripcion: 'Comisión', monto: -12.35 });
  });
});

describe('flujo de 8 semanas (caso a mano)', () => {
  // hoy 10 dic. Semana 0 = 10–16 dic, 1 = 17–23, 2 = 24–30.
  const W = proyectarFlujo({
    hoy: dia('2026-12-10'), banco: 10000, tipoCambio: 7.75,
    cuentas: [
      { saldo: 2000, moneda: 'GTQ', fechaVencimiento: f('2026-12-01') }, // vencida → semana 0
      { saldo: 100, moneda: 'USD', fechaVencimiento: f('2026-12-20') }, // 775 → semana 1
    ],
    fees: [{ dia: dia('2026-12-12'), monto: 1500 }],
    gastos: [
      { monto: 3000, moneda: 'GTQ', fechaVencimiento: f('2026-12-15') },
      { monto: 500, moneda: 'GTQ', fechaVencimiento: null, fecha: f('2026-12-24') },
    ],
    fijos: [{ dia: dia('2026-12-28'), monto: 4500 }, { dia: dia('2026-12-05'), monto: 999 }], // un fijo pasado no cuenta
  });
  it('entradas, salidas y saldo semana a semana', () => {
    expect(W.slice(0, 4).map((w) => [w.desde, w.entradas, w.salidas, w.saldo])).toEqual([
      ['2026-12-10', 3500, 3000, 10500],
      ['2026-12-17', 775, 0, 11275],
      ['2026-12-24', 0, 5000, 6275],
      ['2026-12-31', 0, 0, 6275],
    ]);
    expect(W).toHaveLength(8);
  });
  it('alerta con el texto del Backoffice en la primera semana bajo el mínimo', () => {
    expect(semanaBajoMinimo(W, 7000).mensaje).toBe('El saldo proyectado baja a Q6,275.00 la semana del 24 dic, debajo del mínimo de Q7,000.00');
    expect(semanaBajoMinimo(W, 6000)).toBeNull();
  });
  it('fees: próximo cobro y 2 más, + crédito (D6a: 0 = contado)', () => {
    const fee = (diasCredito) => ({
      id: 1, estado: 'ACTIVO', valorTotal: 1000, moneda: 'GTQ', fechaInicio: f('2026-01-31'), proximoCobro: f('2027-01-31'),
      periodosVivos: new Set(), cliente: { diasCredito },
    });
    const ahora = gt('2026-12-10');
    expect(entradasDeFees([fee(0)], { ahora, tipoCambio: 7.75, diasCreditoDefault: 5 }).map((e) => new Date(e.dia * DIA_MS).toISOString().slice(0, 10)))
      .toEqual(['2027-01-31', '2027-02-28', '2027-03-31']);
    expect(entradasDeFees([fee(null)], { ahora, tipoCambio: 7.75, diasCreditoDefault: 5 })[0].dia).toBe(dia('2027-02-05'));
    expect(entradasDeFees([{ ...fee(0), estado: 'PAUSADO' }], { ahora, tipoCambio: 7.75, diasCreditoDefault: 5 })).toEqual([]);
  });
  it('fijos: un solo día de pago (F12) y no los meses ya generados', () => {
    const fijos = [{ id: 3, activo: true, monto: 100, moneda: 'USD', diaPago: 31, desde: f('2026-01-01') }];
    const out = salidasDeFijos(fijos, new Set(['3:2026-12']), { hoy: dia('2026-12-10'), tipoCambio: 7.75 });
    expect(out.map((o) => [o.mes, new Date(o.dia * DIA_MS).getUTCDate(), o.monto])).toEqual([['2027-01', 28, 775], ['2027-02', 28, 775], ['2027-03', 28, 775]]);
  });
  it('saldo de bancos en GTQ; sin saldo capturado no hay proyección', () => {
    expect(saldoBancos([{ saldo: 1000, moneda: 'GTQ', saldoFecha: null }, { saldo: 10, moneda: 'USD', saldoFecha: null }], 7.75)).toEqual({ banco: 1077.5, conSaldo: false });
  });
});

describe('a8 y caja-umbral', () => {
  const sinAlerta = { alerta: { findFirst: async () => null } };
  const flujo = (extra) => async () => ({ conSaldoBancario: true, bajo: { mensaje: 'El saldo proyectado baja…' }, ...extra });
  it('crea una alerta por día si alguna semana queda bajo el mínimo', async () => {
    const t = await flujoRegla.evaluar({ db: sinAlerta, ahora: gt('2026-12-10'), deps: { cargarFlujo: flujo() } });
    expect(t).toEqual([expect.objectContaining({ periodo: '2026-12-10', payload: { clave: 'flujo_bajo_minimo:2026-12-10', tipo: 'flujo_bajo_minimo', mensaje: 'El saldo proyectado baja…' } })]);
  });
  it('F15: con otra alerta de flujo abierta, o sin saldo bancario, no hace nada', async () => {
    const abierta = { alerta: { findFirst: async () => ({ id: 1 }) } };
    expect(await flujoRegla.evaluar({ db: abierta, ahora: gt('2026-12-10'), deps: { cargarFlujo: flujo() } })).toEqual([]);
    expect(await flujoRegla.evaluar({ db: sinAlerta, ahora: gt('2026-12-10'), deps: { cargarFlujo: flujo({ conSaldoBancario: false }) } })).toEqual([]);
  });
  it('crear-alerta es idempotente por clave', async () => {
    const dup = { alerta: { create: async () => { throw Object.assign(new Error('u'), { code: 'P2002' }); } } };
    expect(await crearAlerta({ db: dup, payload: { clave: 'k', tipo: 't', mensaje: 'm' } })).toEqual({ ok: true, silencioso: true });
  });
  it('D9: con saldo bancario la caja es la de los bancos', async () => {
    const bancos = [{ saldo: 4000, moneda: 'GTQ', saldoFecha: new Date() }];
    const r = await cajaUmbral.bell({ config: { umbralCaja: 5000, tipoCambio: 7.75 }, deps: { bancos, kpis: async () => ({ cajaAcumulada: 99999 }) } });
    expect(r[0].mensaje).toBe('El saldo en bancos (Q4,000) está bajo el umbral objetivo (Q5,000)');
    const sin = await cajaUmbral.bell({ config: { umbralCaja: 5000 }, deps: { bancos: [], kpis: async () => ({ cajaAcumulada: 99999 }) } });
    expect(sin).toEqual([]);
  });
});

describe('Bandeja', () => {
  it('alertas arriba (alta) y movimientos por conciliar (media), con la capacidad de cada uno', () => {
    const items = armarPendientes({
      ahora: gt('2026-12-10'),
      alertas: [{ id: 4, tipo: 'pago_sin_aprobacion', mensaje: 'Salieron Q800.00 del banco…' }],
      movimientos: [
        { id: 7, estado: 'SUGERIDO', monto: 1500, descripcion: 'TRANSF', cuenta: { moneda: 'GTQ' } },
        { id: 8, estado: 'SIN_COINCIDENCIA', monto: -25, descripcion: 'COMISION', cuenta: { moneda: 'GTQ' } },
      ],
    });
    expect(items.map((i) => [i.id, i.prioridad, i.accion.capacidad])).toEqual([
      ['alerta:4', 'alta', 'aprobar'], ['movimiento:7', 'media', 'cobrar'], ['movimiento:8', 'media', 'pagar'],
    ]);
    expect(items[2].titulo).toBe('Clasifica la salida de Q25.00 del banco');
    expect(ALERTAS.pago_sin_factura).toBe('pagar');
  });
});
