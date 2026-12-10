// Fees recurrentes y «Pausar» (Fase 2D). Datos inventados.
import { describe, it, expect } from 'vitest';
import {
  proximoCobroDe, cuentasPendientesDeFee, cobrosProximosDeFee, proximoAlReactivar, descripcionFee,
} from '../fees.js';
import { enPausa, estadoCliente, armarPagos } from '../pagos.js';
import { armarAgenda } from '../pendientes.js';
import feeRecurrente from '../../automatizaciones/reglas/fee-recurrente.js';
import proyectoTerminado from '../../automatizaciones/reglas/proyecto-terminado-cxc.js';
import { aGT } from '../../automatizaciones/types.js';

const gt = (iso, hora = '15:00') => aGT(new Date(`${iso}T${hora}:00Z`)); // 9:00 GT
const d = (iso) => new Date(`${iso}T00:00:00Z`);
const dia = (f) => new Date(f).toISOString().slice(0, 10);
const cliente = { id: 1, nombre: 'Café Inventado', diasCredito: 5, preferenciaFactura: 'SI' };
const fee = (extra = {}) => ({
  id: 7, nombre: 'Redes', estado: 'ACTIVO', valorTotal: 3000, moneda: 'GTQ', esReembolso: false,
  fechaInicio: d('2026-01-31'), proximoCobro: d('2026-01-31'), fechaFin: null, cliente, ...extra,
});

describe('cuentas del fee (a3, D21, F3)', () => {
  it('una por mes hasta hoy, emitida en su fecha, anclada al 31 tras febrero', () => {
    const cuentas = cuentasPendientesDeFee(fee(), { ahora: gt('2026-04-10') });
    expect(cuentas.map((c) => [c.periodo, dia(c.fechaEmision), dia(c.fechaVencimiento)])).toEqual([
      ['2026-01', '2026-01-31', '2026-02-05'],
      ['2026-02', '2026-02-28', '2026-03-05'],
      ['2026-03', '2026-03-31', '2026-04-05'],
    ]);
    expect(dia(cuentas.at(-1).siguiente)).toBe('2026-04-30');
    expect(cuentas[0]).toMatchObject({ descripcion: 'Mensualidad enero 2026', monto: 3000, sinFactura: false, reembolso: false });
  });

  it('crédito 0 vence el mismo día; cliente sin factura y fee de reembolso se heredan', () => {
    const [c] = cuentasPendientesDeFee(
      fee({ proximoCobro: d('2026-04-10'), esReembolso: true, cliente: { ...cliente, diasCredito: 0, preferenciaFactura: 'NO' } }),
      { ahora: gt('2026-04-10') },
    );
    expect(dia(c.fechaVencimiento)).toBe('2026-04-10');
    expect(c).toMatchObject({ sinFactura: true, reembolso: true });
  });

  it('sin crédito propio usa el de Configuración', () => {
    const [c] = cuentasPendientesDeFee(fee({ proximoCobro: d('2026-04-10'), cliente: { ...cliente, diasCredito: null } }), { ahora: gt('2026-04-10'), diasCreditoDefault: 8 });
    expect(dia(c.fechaVencimiento)).toBe('2026-04-18');
  });

  it('nada si el próximo cobro es mañana, si está pausado o si pasó su fecha de fin', () => {
    expect(cuentasPendientesDeFee(fee({ proximoCobro: d('2026-04-11') }), { ahora: gt('2026-04-10') })).toEqual([]);
    expect(cuentasPendientesDeFee(fee({ estado: 'PAUSADO' }), { ahora: gt('2026-04-10') })).toEqual([]);
    expect(cuentasPendientesDeFee(fee({ fechaFin: d('2026-02-15') }), { ahora: gt('2026-04-10') }).map((c) => c.periodo)).toEqual(['2026-01']);
  });

  it('a las 23:00 GT del día 9 todavía no genera la del 10', () => {
    expect(cuentasPendientesDeFee(fee({ proximoCobro: d('2026-04-10') }), { ahora: aGT(new Date('2026-04-10T05:00:00Z')) })).toEqual([]);
  });
});

describe('fee sin próximo cobro (recurrentes previos)', () => {
  it('arranca en el mes actual, en su día ancla, sin rellenar meses pasados', () => {
    const f = fee({ proximoCobro: null, fechaInicio: d('2025-06-15') });
    expect(dia(proximoCobroDe(f, { ahora: gt('2026-04-10') }))).toBe('2026-04-15');
  });
  it('salta los meses que ya tienen su cuenta (la del mes en curso, pregenerada)', () => {
    const f = fee({ proximoCobro: null, fechaInicio: d('2025-06-15') });
    expect(dia(proximoCobroDe(f, { ahora: gt('2026-04-10'), periodosVivos: new Set(['2026-04']) }))).toBe('2026-05-15');
  });
  it('un fee que arranca en el futuro empieza en su inicio', () => {
    expect(dia(proximoCobroDe(fee({ proximoCobro: null, fechaInicio: d('2026-06-01') }), { ahora: gt('2026-04-10') }))).toBe('2026-06-01');
  });
});

describe('reactivar y agenda', () => {
  it('al reactivar no cobra los meses en pausa: siguiente día ancla desde hoy', () => {
    expect(dia(proximoAlReactivar(fee(), { ahora: gt('2026-04-10') }))).toBe('2026-04-30');
    expect(dia(proximoAlReactivar(fee({ proximoCobro: d('2026-05-31') }), { ahora: gt('2026-04-10') }))).toBe('2026-05-31');
  });
  it('cobros de los próximos 7 días entran en la agenda', () => {
    const f = fee({ proximoCobro: d('2026-04-15'), fechaInicio: d('2026-01-15') });
    const fechas = cobrosProximosDeFee(f, { ahora: gt('2026-04-10') });
    expect(fechas.map(dia)).toEqual(['2026-04-15']);
    const agenda = armarAgenda({ ahora: gt('2026-04-10'), fees: fechas.map((fecha) => ({ fee: f, fecha })) });
    expect(agenda[0]).toMatchObject({ titulo: 'Se genera el fee de Café Inventado', detalle: 'Redes', monto: 3000 });
  });
  it('descripción con el mes en minúscula', () => {
    expect(descripcionFee(d('2026-12-01'))).toBe('Mensualidad diciembre 2026');
  });
});

describe('«Pausar» y estado del cliente', () => {
  const ahora = gt('2026-04-10');
  it('pausa con saldo vencido hace más de 30 días (31 sí, 30 no)', () => {
    expect(enPausa({ saldo: 10, fechaVencimiento: d('2026-03-10') }, ahora)).toBe(true);
    expect(enPausa({ saldo: 10, fechaVencimiento: d('2026-03-11') }, ahora)).toBe(false);
    expect(enPausa({ saldo: 0, fechaVencimiento: d('2026-01-01') }, ahora)).toBe(false);
  });
  it('orden Pausar → Vencido → Abonado → Pendiente → Al día → Sin cuentas', () => {
    expect(estadoCliente({ pausa: true, vencido: 1 })).toBe('PAUSAR');
    expect(estadoCliente({ vencido: 1, abonada: true })).toBe('VENCIDO');
    expect(estadoCliente({ vencido: 0, abonada: true, saldo: 5 })).toBe('ABONADO');
    expect(estadoCliente({ vencido: 0, saldo: 5 })).toBe('PENDIENTE');
    expect(estadoCliente({ vencido: 0, saldo: 0, tieneCuentas: true })).toBe('AL_DIA');
    expect(estadoCliente({ vencido: 0, saldo: 0, tieneCuentas: false })).toBe('SIN_CUENTAS');
  });
  it('fila de pagos: fee sin reembolsos, del mes, saldo en GTQ y estado', () => {
    const cuotas = [
      { id: 1, clienteId: 1, monto: 1000, moneda: 'GTQ', cobrado: 400, saldo: 600, estado: 'PENDIENTE', fechaEmision: d('2026-04-01'), fechaVencimiento: d('2026-04-20'), cobros: [{ fecha: d('2026-04-05'), monto: 400 }] },
      { id: 2, clienteId: 1, monto: 100, moneda: 'USD', cobrado: 0, saldo: 100, estado: 'PENDIENTE', fechaEmision: d('2026-02-01'), fechaVencimiento: d('2026-02-05'), cobros: [] },
    ];
    const fees = [
      { clienteId: 1, valorTotal: 3000, moneda: 'GTQ', estado: 'ACTIVO', esReembolso: false, fechaInicio: d('2026-01-01') },
      { clienteId: 1, valorTotal: 500, moneda: 'GTQ', estado: 'ACTIVO', esReembolso: true, fechaInicio: d('2026-01-01') },
      { clienteId: 1, valorTotal: 800, moneda: 'GTQ', estado: 'ACTIVO', esReembolso: false, fechaInicio: d('2026-05-01') },
    ];
    const [fila] = armarPagos({ clientes: [{ id: 1, nombre: 'Café' }], cuotas, fees, ahora, tipoCambio: 7.75 });
    expect(fila).toMatchObject({
      fee: 3000, feePorArrancar: 800, generadoMes: 1000, cobradoMes: 400,
      saldo: 1375, vencido: 775, cuentasAbiertas: 2, estado: 'PAUSAR',
    });
    expect(fila.proximo).toMatchObject({ id: 2 });
    expect(fila.ultimoPago).toMatchObject({ monto: 400, moneda: 'GTQ' });
  });
});

describe('reglas gateadas por FINANZAS_CICLO_ENABLED', () => {
  const apagado = { cicloHabilitado: () => false };
  it('fee-recurrente y proyecto-terminado-cxc no generan con el flag apagado', async () => {
    expect(await feeRecurrente.evaluar({ db: {}, ahora: gt('2026-04-10'), deps: apagado })).toEqual([]);
    expect(await proyectoTerminado.evaluar({ db: {}, payload: { proyectoId: 1 }, deps: apagado })).toEqual([]);
  });

  it('fee-recurrente: retira las pregeneradas y genera un target por mes debido', async () => {
    const db = {
      cuotaPago: {
        findMany: async ({ select }) => (select.id
          ? [{ id: 90, proyectoId: 7, periodo: '2026-05' }] // pregenerada de mayo
          : [{ proyectoId: 7, periodo: '2026-04' }, { proyectoId: 7, periodo: '2026-05' }]),
      },
      proyecto: { findMany: async () => [fee({ proximoCobro: null, fechaInicio: d('2025-06-10') })] },
    };
    const targets = await feeRecurrente.evaluar({
      db, ahora: gt('2026-05-12'), deps: { cicloHabilitado: () => true, finanzas: { diasCreditoDefault: 5 } },
    });
    expect(targets.map((t) => [t.entidadId, t.periodo, t.payload.tipo])).toEqual([
      ['pregeneradas', '2026-05-12', 'retirar'],
      ['7', '2026-05', 'cuenta'], // mayo quedó libre al retirar la pregenerada; abril ya tenía la suya
    ]);
    expect(dia(targets[1].payload.fechaEmision)).toBe('2026-05-10');
    expect(dia(targets[1].payload.siguiente)).toBe('2026-06-10');
  });

  it('proyecto-terminado-cxc: cuenta por el saldo sin cuenta', async () => {
    const db = { proyecto: { findFirst: async () => ({ id: 3, nombre: 'Video', valorTotal: 10000, moneda: 'GTQ', cuotas: [{ monto: 4000 }, { monto: 2500 }] }) } };
    const [t] = await proyectoTerminado.evaluar({ db, payload: { proyectoId: 3 }, deps: { cicloHabilitado: () => true } });
    expect(t).toMatchObject({ entidadId: '3', periodo: 'saldo:2', payload: { monto: 3500, descripcion: 'Saldo del proyecto', origen: 'PROYECTO_TERMINADO' } });
  });
});

describe('acción generar-fee (orden de los meses)', async () => {
  const { default: generarFee } = await import('../../automatizaciones/acciones/generar-fee.js');
  const dbCon = (proximoCobro, previas = {}) => {
    const creadas = [];
    const tx = {
      proyecto: { findFirst: async () => ({ id: 7, estado: 'ACTIVO', proximoCobro }), update: async ({ data }) => { tx.prox = data.proximoCobro; } },
      cuotaPago: {
        findFirst: async ({ where }) => previas[where.eliminado ? 'eliminada' : 'viva'] || null,
        create: async ({ data }) => creadas.push(data),
        update: async ({ data }) => creadas.push({ revivida: true, ...data }),
      },
    };
    return { db: { $transaction: (fn) => fn(tx) }, tx, creadas };
  };
  const payload = { tipo: 'cuenta', proyectoId: 7, periodo: '2026-11', fechaEmision: d('2026-11-30'), fechaVencimiento: d('2026-12-05'), siguiente: d('2026-12-31'), monto: 3000, moneda: 'GTQ' };

  it('si falta un mes anterior falla (se reintenta) en vez de marcarse hecho', async () => {
    const { db, creadas } = dbCon(d('2026-10-31'));
    expect(await generarFee({ db, payload })).toMatchObject({ ok: false });
    expect(creadas).toEqual([]);
  });
  it('si ya se generó (próximo cobro adelante) queda hecho sin crear', async () => {
    const { db, creadas } = dbCon(d('2026-12-31'));
    expect(await generarFee({ db, payload })).toEqual({ ok: true, silencioso: true });
    expect(creadas).toEqual([]);
  });
  it('crea la cuenta y adelanta el próximo cobro; revive la retirada a la papelera', async () => {
    const nueva = dbCon(d('2026-11-30'));
    expect(await generarFee({ db: nueva.db, payload })).toEqual({ ok: true, silencioso: false });
    expect(nueva.creadas[0]).toMatchObject({ periodo: '2026-11', origen: 'FEE_RECURRENTE', numero: 0 });
    expect(dia(nueva.tx.prox)).toBe('2026-12-31');
    const retirada = dbCon(d('2026-11-30'), { eliminada: { id: 5, eliminado: true } });
    await generarFee({ db: retirada.db, payload });
    expect(retirada.creadas[0]).toMatchObject({ revivida: true, eliminado: false, estado: 'PENDIENTE' });
  });
});
