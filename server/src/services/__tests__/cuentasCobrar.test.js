// Cuentas por cobrar: cobros parciales, anulación, IVA y factura emitida,
// contra una base en memoria (sin Prisma ni Postgres).
import { describe, it, expect } from 'vitest';
import {
  registrarCobro, anularCobro, cobrarSaldo, deshacerCobros, alternarIva,
  alternarFacturaEmitida, cambioDeMonto, estadoTrasMonto, conSaldo,
} from '../cuentasCobrar.js';

function baseEnMemoria(cuotas) {
  const filas = new Map(cuotas.map((c) => [c.id, { estado: 'PENDIENTE', masIva: false, base: null, sinFactura: false, facturaEmitida: false, moneda: 'GTQ', eliminado: false, ...c }]));
  const cobros = [];
  const conCobros = (c) => c && ({ ...c, cobros: cobros.filter((k) => k.cuotaId === c.id && !k.eliminado) });
  return {
    cobros,
    cuotaPago: {
      findFirst: async ({ where }) => {
        const c = filas.get(where.id);
        return c && (where.eliminado === undefined || c.eliminado === where.eliminado) ? conCobros(c) : null;
      },
      update: async ({ where, data }) => { Object.assign(filas.get(where.id), data); return conCobros(filas.get(where.id)); },
    },
    cobroCuota: {
      create: async ({ data }) => { const k = { id: cobros.length + 1, eliminado: false, ...data }; cobros.push(k); return k; },
      findFirst: async ({ where }) => cobros.find((k) => k.id === where.id && k.eliminado === where.eliminado) || null,
      update: async ({ where, data }) => Object.assign(cobros.find((k) => k.id === where.id), data),
    },
  };
}

const usuario = { nombre: 'Prueba' };

describe('registrarCobro', () => {
  it('un cobro parcial deja saldo y no marca PAGADA', async () => {
    const db = baseEnMemoria([{ id: 1, monto: 1000 }]);
    const { cuota, saldada } = await registrarCobro(db, { cuotaId: 1, monto: 400, forma: 'Cheque', usuario });
    expect(saldada).toBe(false);
    expect(cuota).toMatchObject({ cobrado: 400, saldo: 600, abonada: true, estado: 'PENDIENTE' });
  });

  it('el cobro que salda marca PAGADA con la fecha del cobro', async () => {
    const db = baseEnMemoria([{ id: 1, monto: 1000 }]);
    await registrarCobro(db, { cuotaId: 1, monto: 400, forma: 'Cheque', usuario });
    const { cuota, saldada } = await registrarCobro(db, { cuotaId: 1, monto: 600, fecha: '2026-03-10T06:00:00Z', forma: 'Transferencia', usuario });
    expect(saldada).toBe(true);
    expect(cuota.estado).toBe('PAGADA');
    expect(cuota.fechaPago.toISOString()).toBe('2026-03-10T06:00:00.000Z');
    expect(cuota.saldo).toBe(0);
  });

  it('rechaza montos fuera de 0.01–saldo con el mensaje del Backoffice', async () => {
    const db = baseEnMemoria([{ id: 1, monto: 1000 }]);
    await expect(registrarCobro(db, { cuotaId: 1, monto: 1000.01, forma: 'Cheque', usuario }))
      .rejects.toMatchObject({ status: 400, message: 'El monto debe estar entre Q0.01 y Q1,000.00.' });
    await expect(registrarCobro(db, { cuotaId: 1, monto: 0, forma: 'Cheque', usuario })).rejects.toMatchObject({ status: 400 });
  });

  it('rechaza formas desconocidas y cuentas ya cobradas', async () => {
    const db = baseEnMemoria([{ id: 1, monto: 100 }]);
    await expect(registrarCobro(db, { cuotaId: 1, monto: 10, forma: 'Bitcoin', usuario })).rejects.toMatchObject({ status: 400 });
    await registrarCobro(db, { cuotaId: 1, monto: 100, forma: 'Efectivo', usuario });
    await expect(registrarCobro(db, { cuotaId: 1, monto: 1, forma: 'Efectivo', usuario }))
      .rejects.toMatchObject({ message: 'Esta cuenta ya está cobrada.' });
  });

  it('404 si la cuenta no existe o está eliminada', async () => {
    const db = baseEnMemoria([{ id: 1, monto: 100, eliminado: true }]);
    await expect(registrarCobro(db, { cuotaId: 1, monto: 10, usuario })).rejects.toMatchObject({ status: 404 });
  });
});

describe('anular, cobrar saldo y deshacer', () => {
  it('anular el cobro que saldaba reabre la cuenta', async () => {
    const db = baseEnMemoria([{ id: 1, monto: 500 }]);
    const { cobro } = await registrarCobro(db, { cuotaId: 1, monto: 500, forma: 'Depósito', usuario });
    const { cuota, reabierta } = await anularCobro(db, { cobroId: cobro.id, usuario });
    expect(reabierta).toBe(true);
    expect(cuota).toMatchObject({ estado: 'PENDIENTE', fechaPago: null, saldo: 500 });
  });

  it('cobrarSaldo cobra solo lo que falta', async () => {
    const db = baseEnMemoria([{ id: 1, monto: 900 }]);
    await registrarCobro(db, { cuotaId: 1, monto: 300, forma: 'Cheque', usuario });
    const { cuota, cobro } = await cobrarSaldo(db, { cuotaId: 1, usuario });
    expect(Number(cobro.monto)).toBe(600);
    expect(cobro.forma).toBe('No registrada');
    expect(cuota.estado).toBe('PAGADA');
  });

  it('deshacerCobros anula todo y deja PENDIENTE', async () => {
    const db = baseEnMemoria([{ id: 1, monto: 900 }]);
    await registrarCobro(db, { cuotaId: 1, monto: 300, forma: 'Cheque', usuario });
    await cobrarSaldo(db, { cuotaId: 1, usuario });
    const { cuota, anulados } = await deshacerCobros(db, { cuotaId: 1, usuario });
    expect(anulados).toBe(2);
    expect(cuota).toMatchObject({ estado: 'PENDIENTE', cobrado: 0, saldo: 900 });
  });
});

describe('IVA y factura emitida', () => {
  it('agrega y quita el IVA al centavo', async () => {
    const db = baseEnMemoria([{ id: 1, monto: 1000 }]);
    let r = await alternarIva(db, { cuotaId: 1 });
    expect(r.cuota).toMatchObject({ masIva: true, base: 1000, monto: 1120 });
    expect(r.mensaje).toBe('IVA 12% agregado: Q1,000.00 + Q120.00 = Q1,120.00');
    r = await alternarIva(db, { cuotaId: 1 });
    expect(r.cuota).toMatchObject({ masIva: false, base: null, monto: 1000 });
  });

  it('no deja quitar el IVA si lo cobrado supera la base (F8)', async () => {
    const db = baseEnMemoria([{ id: 1, monto: 1000 }]);
    await alternarIva(db, { cuotaId: 1 });
    await registrarCobro(db, { cuotaId: 1, monto: 1050, forma: 'Cheque', usuario });
    await expect(alternarIva(db, { cuotaId: 1 })).rejects.toMatchObject({ message: 'Ya se cobró Q1,050.00: no se puede quitar el IVA.' });
  });

  it('quitar el IVA cuando lo cobrado iguala la base salda la cuenta', async () => {
    const db = baseEnMemoria([{ id: 1, monto: 1000 }]);
    await alternarIva(db, { cuotaId: 1 });
    await registrarCobro(db, { cuotaId: 1, monto: 1000, forma: 'Cheque', usuario });
    const { cuota } = await alternarIva(db, { cuotaId: 1 });
    expect(cuota).toMatchObject({ estado: 'PAGADA', saldo: 0 });
  });

  it('cuentas sin factura: ni IVA ni factura emitida (F9)', async () => {
    const db = baseEnMemoria([{ id: 1, monto: 1000, sinFactura: true }]);
    await expect(alternarIva(db, { cuotaId: 1 })).rejects.toMatchObject({ status: 400 });
    await expect(alternarFacturaEmitida(db, { cuotaId: 1 })).rejects.toMatchObject({ message: 'Esta cuenta es sin factura.' });
  });

  it('factura emitida guarda fecha y número, y se puede desmarcar', async () => {
    const db = baseEnMemoria([{ id: 1, monto: 1000 }]);
    let r = await alternarFacturaEmitida(db, { cuotaId: 1, numeroFactura: ' A-123 ' });
    expect(r.cuota).toMatchObject({ facturaEmitida: true, numeroFactura: 'A-123' });
    expect(r.cuota.fechaFacturaEmitida).toBeInstanceOf(Date);
    r = await alternarFacturaEmitida(db, { cuotaId: 1 });
    expect(r.cuota).toMatchObject({ facturaEmitida: false, fechaFacturaEmitida: null });
  });
});

describe('edición del monto', () => {
  const cuota = (extra) => ({ id: 1, monto: 1000, estado: 'PENDIENTE', masIva: false, cobros: [{ monto: 400 }], ...extra });

  it('no deja bajar el total por debajo de lo cobrado', () => {
    expect(() => cambioDeMonto(cuota(), { monto: 300 })).toThrow('Esta cuenta ya tiene Q400.00 cobrado: el total no puede ser menor.');
    expect(cambioDeMonto(cuota(), { monto: 400 })).toEqual({ monto: 400 });
  });

  it('con IVA agregado se edita la base y el total se recalcula', () => {
    expect(cambioDeMonto(cuota({ masIva: true, base: 1000, monto: 1120 }), { base: 2000 })).toEqual({ base: 2000, monto: 2240 });
    expect(() => cambioDeMonto(cuota({ masIva: true, base: 1000, monto: 1120 }), { monto: 1500 })).toThrow(/edita el monto sin IVA/);
  });

  it('sincroniza el estado con el saldo', () => {
    expect(estadoTrasMonto(cuota({ monto: 400 }))).toMatchObject({ estado: 'PAGADA' });
    expect(estadoTrasMonto(cuota({ estado: 'PAGADA' }))).toEqual({ estado: 'PENDIENTE', fechaPago: null });
    expect(estadoTrasMonto(cuota())).toEqual({});
  });

  it('conSaldo ignora cobros anulados', () => {
    expect(conSaldo({ monto: 100, cobros: [{ monto: 30 }, { monto: 70, eliminado: true }] })).toMatchObject({ cobrado: 30, saldo: 70 });
  });
});
