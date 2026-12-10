// Fase 5: cada cifra contra su fórmula (§1.4) con datos sembrados e inventados.
// «ahora» = jueves 10 dic 2026, 9:00 en Guatemala; tipo de cambio 7.8.
import { describe, it, expect } from 'vitest';
import { saludo, q0, frase, cifras, clientesConSaldo, antiguedadCartera, diasParaCobrar, entregasProduccion } from '../dossier.js';
import { presupuesto3Meses } from '../presupuesto.js';
import { calendarioFiscal, daCredito } from '../calendarioFiscal.js';
import { ingresosPorCliente } from '../ingresosCliente.js';

const ahora = new Date('2026-12-10T09:00:00Z');
const tipoCambio = 7.8;
const d = (s) => new Date(`${s}T00:00:00Z`);
const cli = (id, nombre) => ({ id, nombre });
const N = cli(1, 'Norte'); const S = cli(2, 'Sur'); const E = cli(3, 'Este'); const O = cli(4, 'Oeste');

// Abiertas, por vencimiento (como las entrega cuentasAbiertas)
const cuentas = [
  { id: 2, saldo: 100, moneda: 'USD', fechaVencimiento: d('2026-10-01'), cliente: S }, // −70 d → 780
  { id: 5, saldo: 300, moneda: 'GTQ', fechaVencimiento: d('2026-11-05'), cliente: O }, // −35 d
  { id: 1, saldo: 1000, moneda: 'GTQ', fechaVencimiento: d('2026-11-30'), cliente: N }, // −10 d
  { id: 3, saldo: 500, moneda: 'GTQ', fechaVencimiento: d('2026-12-10'), cliente: E }, // hoy
  { id: 4, saldo: 2000, moneda: 'GTQ', fechaVencimiento: d('2026-12-15'), cliente: N }, // +5 d
];

describe('Inicio: saludo y frase (F18)', () => {
  it('saluda según la hora de Guatemala', () => {
    expect(saludo(ahora)).toBe('Buenos días');
    expect(saludo(new Date('2026-12-10T15:00:00Z'))).toBe('Buenas tardes');
    expect(saludo(new Date('2026-12-10T20:00:00Z'))).toBe('Buenas noches');
  });

  it('Q0 redondea a quetzales enteros', () => {
    expect(q0(14450)).toBe('Q14,450');
    expect(q0(-1234.5)).toBe('-Q1,235');
  });

  it('arma la frase con por cobrar, vencidos, lo de hoy y la próxima producción', () => {
    const emisiones = [
      { fechaEmision: d('2026-12-10'), cliente: S }, // hoy: no cuenta
      { fechaEmision: d('2026-12-19'), cliente: E }, // +9: fuera
      { fechaEmision: d('2026-12-14'), cliente: N },
    ];
    expect(frase({ cuentas, emisiones, ahora, tipoCambio })).toBe(
      'Tienes Q4,580 por cobrar en 5 cuentas. Q2,080 ya están vencidos (Sur, Oeste, Norte). '
      + 'Hoy vence Q500 de Este. Próxima producción: Norte el lunes 14.',
    );
  });

  it('sin vencimiento hoy habla de la semana; sin cuentas, de que todo está al día', () => {
    const sinHoy = cuentas.filter((c) => c.id !== 3);
    expect(frase({ cuentas: sinHoy, ahora, tipoCambio })).toBe(
      'Tienes Q4,080 por cobrar en 4 cuentas. Q2,080 ya están vencidos (Sur, Oeste, Norte). Esta semana vencen Q2,000.',
    );
    expect(frase({ cuentas: [], ahora, tipoCambio })).toBe('No hay nada por cobrar: todo está al día.');
  });
});

describe('Inicio y Tablero: cifras', () => {
  const fees = [
    { estado: 'ACTIVO', esReembolso: false, valorTotal: 5000, moneda: 'GTQ', fechaInicio: d('2026-01-01') },
    { estado: 'ACTIVO', esReembolso: false, valorTotal: 1000, moneda: 'USD', fechaInicio: d('2027-01-01') }, // por arrancar
    { estado: 'ACTIVO', esReembolso: true, valorTotal: 2000, moneda: 'GTQ', fechaInicio: d('2026-01-01') },
    { estado: 'PAUSADO', esReembolso: false, valorTotal: 3000, moneda: 'GTQ', fechaInicio: d('2026-01-01') },
  ];
  const cobrosMes = [{ monto: 1500, cuota: { moneda: 'GTQ' } }, { monto: 100, cuota: { moneda: 'USD' } }];

  it('por cobrar, vencido, cobrado del mes por cobros e ingreso mensual', () => {
    expect(cifras({ cuentas, cobrosMes, fees, ahora, tipoCambio })).toEqual({
      porCobrar: 4580, cuentasAbiertas: 5, vencido: 2080, cuentasVencidas: 3,
      cobradoMes: 2280, ingresoMensual: 5000, ingresoPorArrancar: 7800,
    });
  });

  it('clientes con saldo: más vencido primero', () => {
    const top = clientesConSaldo(cuentas, { ahora, tipoCambio });
    expect(top.map((f) => [f.cliente.nombre, f.saldo, f.vencido])).toEqual([
      ['Norte', 3000, 1000], ['Sur', 780, 780], ['Oeste', 300, 300], ['Este', 500, 0],
    ]);
    expect(top[0].proxima.dias).toBe(5);
    expect(top[3].proxima.dias).toBe(0);
  });

  it('antigüedad de cartera por rangos', () => {
    expect(antiguedadCartera(cuentas, { ahora, tipoCambio })).toEqual([
      { rango: 'Por vencer', monto: 2500 },
      { rango: '1–30 días', monto: 1000 },
      { rango: '31–60 días', monto: 300 },
      { rango: 'Más de 60', monto: 780 },
    ]);
  });

  it('días para cobrar: de la emisión al último cobro, promedio', () => {
    expect(diasParaCobrar([
      { fechaEmision: d('2026-11-01'), cobros: [{ fecha: d('2026-11-05') }, { fecha: d('2026-11-11') }] }, // 10
      { fechaEmision: null, fechaEnvio: null, fechaVencimiento: d('2026-10-01'), cobros: [{ fecha: d('2026-10-21') }] }, // 20
      { fechaEmision: d('2026-11-01'), cobros: [] },
    ])).toBe(15);
    expect(diasParaCobrar([])).toBeNull();
  });

  it('entregas de producción: vencidas y de los próximos 7 días, sin completar', () => {
    const proyecto = { id: 9, nombre: 'Campaña', cliente: { nombre: 'Norte' } };
    const lista = entregasProduccion([
      { id: 1, nombre: 'Reel 1', fechaEntrega: d('2026-12-12'), completada: false, proyecto },
      { id: 2, nombre: 'Reel 2', fechaEntrega: d('2026-12-11'), completada: true, proyecto },
      { id: 3, nombre: 'Reel 3', fechaEntrega: d('2026-12-25'), completada: false, proyecto },
      { id: 4, nombre: 'Reel 4', fechaEntrega: d('2026-12-08'), completada: false, proyecto },
      { id: 5, nombre: 'Reel 5', fechaEntrega: null, completada: false, proyecto },
    ], { ahora });
    expect(lista.map((u) => [u.id, u.dias])).toEqual([[4, -2], [1, 2]]);
    expect(lista[0].cliente).toBe('Norte');
  });
});

describe('Presupuesto de 3 meses', () => {
  const fees = [
    { estado: 'ACTIVO', esReembolso: false, valorTotal: 1120, moneda: 'GTQ', fechaInicio: d('2026-01-15'), cliente: { preferenciaFactura: 'SI' } },
    { estado: 'ACTIVO', esReembolso: false, valorTotal: 2000, moneda: 'GTQ', fechaInicio: d('2026-06-01'), cliente: { preferenciaFactura: 'NO' } },
    { estado: 'ACTIVO', esReembolso: false, valorTotal: 100, moneda: 'USD', fechaInicio: d('2027-01-10'), cliente: { preferenciaFactura: 'POR_CONFIRMAR' } },
    { estado: 'ACTIVO', esReembolso: true, valorTotal: 5000, moneda: 'GTQ', fechaInicio: d('2026-01-01'), cliente: { preferenciaFactura: 'SI' } },
    { estado: 'PAUSADO', esReembolso: false, valorTotal: 5000, moneda: 'GTQ', fechaInicio: d('2026-01-01'), cliente: { preferenciaFactura: 'SI' } },
  ];
  const unicas = [
    { monto: 2240, moneda: 'GTQ', sinFactura: false, fechaEmision: d('2026-12-05') },
    { monto: 500, moneda: 'GTQ', sinFactura: true, fechaEmision: null, fechaEnvio: null, fechaVencimiento: d('2027-01-20') },
    { monto: 112, moneda: 'USD', sinFactura: false, fechaEmision: d('2027-02-03') },
  ];
  const fijos = [
    { id: 1, nombre: 'Oficina', activo: true, monto: 1500, moneda: 'GTQ', desde: d('2026-01-01') },
    { id: 2, nombre: 'Software', activo: true, monto: 100, moneda: 'USD', desde: d('2026-01-01') },
    { id: 3, nombre: 'Planilla', activo: true, monto: 0, moneda: 'GTQ', desde: d('2026-01-01') },
    { id: 4, nombre: 'Bodega', activo: true, monto: 400, moneda: 'GTQ', desde: d('2027-01-01') },
    { id: 5, nombre: 'Viejo', activo: false, monto: 999, moneda: 'GTQ', desde: d('2026-01-01') },
  ];

  it('fees netos + cuotas únicas sin IVA − fijos, mes a mes', () => {
    const p = presupuesto3Meses({ fees, unicas, fijos, ahora, tipoCambio });
    expect(p.meses.map((m) => [m.mes, m.feesNetos, m.unicasNetas, m.fijosMes, m.resultado])).toEqual([
      ['2026-12', 3000, 2000, 2280, 2720],
      ['2027-01', 3696.43, 500, 2680, 1516.43],
      ['2027-02', 3696.43, 780, 2680, 1796.43],
    ]);
    expect(p.meses[0].nombre).toBe('diciembre 2026');
    expect(p.faltaMonto).toEqual(['Planilla']);
    expect(p.fijos.map((f) => f.nombre)).toEqual(['Oficina', 'Software', 'Planilla', 'Bodega']);
    expect(p.totalFijosMes).toBe(2680);
  });
});

describe('Calendario fiscal', () => {
  const fees = [
    { estado: 'ACTIVO', esReembolso: false, valorTotal: 1120, moneda: 'GTQ', fechaInicio: d('2026-01-15'), cliente: { preferenciaFactura: 'SI' } }, // 120
    { estado: 'ACTIVO', esReembolso: false, valorTotal: 2240, moneda: 'GTQ', fechaInicio: d('2026-01-15'), cliente: { preferenciaFactura: 'NO' } },
    { estado: 'ACTIVO', esReembolso: false, valorTotal: 560, moneda: 'GTQ', fechaInicio: d('2026-12-20'), cliente: { preferenciaFactura: 'POR_CONFIRMAR' } }, // 60
    { estado: 'ACTIVO', esReembolso: false, valorTotal: 1120, moneda: 'GTQ', fechaInicio: d('2027-01-05'), cliente: { preferenciaFactura: 'SI' } },
    { estado: 'ACTIVO', esReembolso: true, valorTotal: 1120, moneda: 'GTQ', fechaInicio: d('2026-01-15'), cliente: { preferenciaFactura: 'SI' } },
    { estado: 'PAUSADO', esReembolso: false, valorTotal: 1120, moneda: 'GTQ', fechaInicio: d('2026-01-15'), cliente: { preferenciaFactura: 'SI' } },
  ];
  const unicas = [
    { monto: 2240, moneda: 'GTQ', sinFactura: false, fechaEmision: d('2026-12-03') }, // 240
    { monto: 1120, moneda: 'GTQ', sinFactura: true, fechaEmision: d('2026-12-04') },
    { monto: 1120, moneda: 'GTQ', sinFactura: false, fechaEmision: d('2026-11-28') },
  ];
  const g = (extra) => ({ moneda: 'GTQ', monedaOriginal: null, estadoPago: 'APROBADA', numeroFactura: null, gastoFijoId: null, fecha: d('2026-12-02'), ...extra });
  const gastos = [
    g({ monto: 1120, numeroFactura: 'A-1' }), // 120
    g({ monto: 560 }), // sin factura
    g({ monto: 2240, numeroFactura: 'Recurrente', gastoFijoId: 1, gastoFijo: { conFactura: true } }), // 240
    g({ monto: 1120, numeroFactura: 'Recurrente', gastoFijoId: 2, gastoFijo: { conFactura: false } }),
    g({ monto: 780, monedaOriginal: 'USD', numeroFactura: 'Recurrente', gastoFijoId: 3, gastoFijo: { conFactura: true } }),
    g({ monto: 1120, numeroFactura: 'B-2', estadoPago: 'RECHAZADA' }),
    g({ monto: 1120, numeroFactura: 'C-3', fecha: d('2026-11-30') }),
  ];

  it('IVA del mes: débito − crédito, con sus fechas, ordenado', () => {
    const c = calendarioFiscal({ fees, unicas, gastos, ahora, tipoCambio });
    expect(c.mes).toBe('2026-12');
    expect(c.obligaciones.map((o) => [o.clave, o.fecha, o.dias, o.montoEstimado])).toEqual([
      ['cierre', '2027-01-08', 29, null],
      ['iva', '2027-01-31', 52, 60],
      ['isr', '2027-01-31', 52, null],
    ]);
    const iva = c.obligaciones.find((o) => o.clave === 'iva');
    expect([iva.debito, iva.credito]).toEqual([420, 360]);
    expect(iva.titulo).toBe('Declaración de IVA de diciembre');
    expect(c.obligaciones.find((o) => o.clave === 'isr').titulo).toBe('ISR del 4.º trimestre');
  });

  it('ISR del primer trimestre vence el 30 de abril', () => {
    const c = calendarioFiscal({ ahora: new Date('2026-02-10T09:00:00Z'), tipoCambio });
    expect(c.obligaciones.find((o) => o.clave === 'isr')).toMatchObject({ fecha: '2026-04-30', titulo: 'ISR del 1.er trimestre' });
  });

  it('crédito fiscal: quetzales de origen, con factura, no rechazado', () => {
    expect(gastos.map(daCredito)).toEqual([true, false, true, false, false, false, true]);
  });
});

describe('Ingresos por cliente', () => {
  const clientes = [
    { id: 1, nombre: 'Norte', activo: true, preferenciaFactura: 'SI', contenidoMensual: [{ tipo: 'Reels', cantidad: 4 }] },
    { id: 2, nombre: 'Sur', activo: true, preferenciaFactura: 'NO', contenidoMensual: [] },
    { id: 3, nombre: 'Este', activo: false, preferenciaFactura: 'SI', contenidoMensual: [] },
    { id: 4, nombre: 'Oeste', activo: false, preferenciaFactura: 'SI', contenidoMensual: null },
  ];
  const fee = (clienteId, valorTotal, extra = {}) => ({ clienteId, valorTotal, moneda: 'GTQ', estado: 'ACTIVO', esReembolso: false, fechaInicio: d('2026-01-01'), ...extra });
  const fees = [
    fee(1, 3000), fee(1, 1000, { esReembolso: true }), fee(1, 500, { estado: 'PAUSADO' }),
    fee(2, 100, { moneda: 'USD', fechaInicio: d('2026-03-01') }), fee(2, 2000, { fechaInicio: d('2027-01-01') }),
  ];
  const unicas = [{ monto: 1500, moneda: 'GTQ', proyecto: { clienteId: 1 } }, { monto: 800, moneda: 'GTQ', proyecto: { clienteId: 4 } }];
  const costos = [{ monto: 400, moneda: 'GTQ', proyecto: { clienteId: 1 } }, { monto: 10, moneda: 'USD', proyecto: { clienteId: 2 } }, { monto: 50, moneda: 'GTQ', proyecto: null }];

  it('mensual hoy, por arrancar, pausado, reembolso aparte, únicas, costos y peso', () => {
    const r = ingresosPorCliente({ clientes, fees, unicas, costos, ahora, tipoCambio });
    expect(r.totalMensual).toBe(3780);
    expect(r.filas.map((f) => [f.cliente.nombre, f.mensualHoy, f.mensualPorArrancar, f.mensualPausado, f.reembolsoPauta, f.cuotasUnicas, f.costosDirectos, f.peso])).toEqual([
      ['Norte', 3000, 0, 500, 1000, 1500, 400, 79.37],
      ['Sur', 780, 2000, 0, 0, 0, 78, 20.63],
      ['Oeste', 0, 0, 0, 0, 800, 0, 0],
    ]);
    expect(r.filas[0].contenido).toEqual([{ tipo: 'Reels', cantidad: 4 }]);
    expect(r.filas[2].contenido).toEqual([]);
  });
});
