// Reglas de cobro heredadas del TORO Backoffice (datos inventados).
import { describe, it, expect } from 'vitest';
import {
  r2, saldoCuenta, agregarIva, quitarIva, ivaDeSaldo, desgloseCobro, ivaContenido,
  netoFee, retencionIsr, diasCreditoEfectivos, fechaVencimiento, sumarMeses,
} from '../services/fiscal.js';

const gt = (s) => new Date(`${s}T06:00:00Z`); // medianoche GT
const iso = (d) => d.toISOString().slice(0, 10);

describe('r2 (redondeo del Backoffice)', () => {
  it('sube los .5 que el float guarda como .4999…', () => {
    expect(r2(2.675)).toBe(2.68);
    expect(r2(1.005)).toBe(1.01);
    expect(r2(10)).toBe(10);
  });
  it('saldo = total − cobrado', () => {
    expect(saldoCuenta(1000, 250.5)).toBe(749.5);
    expect(saldoCuenta(100.1, 100.1)).toBe(0);
  });
});

describe('+ IVA 12 %', () => {
  it('el total pasa a base y se suma el 12 %', () => {
    expect(agregarIva({ total: 1000, cobrado: 0 })).toEqual({ base: 1000, total: 1120 });
    expect(agregarIva({ total: 333.33, cobrado: 0 })).toEqual({ base: 333.33, total: 373.33 });
  });
  it('rechaza una cuenta ya cobrada', () => {
    expect(() => agregarIva({ total: 500, cobrado: 500 })).toThrow('Esta cuenta ya está cobrada.');
  });
  it('quitar vuelve a la base guardada', () => {
    expect(quitarIva({ total: 1120, base: 1000, cobrado: 0 })).toEqual({ base: null, total: 1000 });
  });
  it('quitar sin base usa total / 1.12', () => {
    expect(quitarIva({ total: 1120, base: null, cobrado: 0 }).total).toBe(1000);
  });
  it('quitar se rechaza con mensaje si lo cobrado supera la base', () => {
    const intento = () => quitarIva({ total: 1120, base: 1000, cobrado: 1050 });
    expect(intento).toThrow('Ya se cobró Q1,050.00: no se puede quitar el IVA.');
    try { intento(); } catch (e) { expect(e.status).toBe(400); }
  });
});

describe('Desglose de la imagen de cobro', () => {
  it('IVA solo de las cuentas con IVA agregado', () => {
    expect(ivaDeSaldo(1120, true)).toBe(120);
    expect(ivaDeSaldo(1120, false)).toBe(0);
    expect(desgloseCobro([{ saldo: 1120, masIva: true }, { saldo: 500, masIva: false }]))
      .toEqual({ iva: 120, total: 1620, subtotal: 1500 });
  });
});

describe('IVA contenido, neto de fee y retención ISR', () => {
  it('sin factura no hay IVA', () => {
    expect(r2(ivaContenido(1120, true))).toBe(120);
    expect(ivaContenido(1120, false)).toBe(0);
  });
  it('neto del fee: sin IVA salvo cliente «No»', () => {
    expect(r2(netoFee(1120, 'SI'))).toBe(1000);
    expect(r2(netoFee(1120, 'POR_CONFIRMAR'))).toBe(1000);
    expect(netoFee(1120, 'NO')).toBe(1120);
  });
  it('retención ISR = 5 % de la base, solo con la marca', () => {
    expect(retencionIsr(1120, true)).toBe(50);
    expect(retencionIsr(1120, false)).toBe(0);
  });
});

describe('Crédito y vencimiento', () => {
  it('0 días es contado (corrige el `credito or 5`)', () => {
    expect(diasCreditoEfectivos(0)).toBe(0);
    expect(diasCreditoEfectivos(null)).toBe(5);
    expect(diasCreditoEfectivos(undefined, 8)).toBe(8);
    expect(diasCreditoEfectivos(15)).toBe(15);
  });
  it('vence = emisión + crédito', () => {
    expect(iso(fechaVencimiento(gt('2026-01-28'), 5))).toBe('2026-02-02');
    expect(iso(fechaVencimiento(gt('2026-01-28'), 0))).toBe('2026-01-28');
    expect(fechaVencimiento(gt('2026-01-28'), 0).toISOString()).toBe('2026-01-28T06:00:00.000Z');
  });
});

describe('sumarMeses (addM con ancla)', () => {
  it('recorta al último día del mes', () => {
    expect(iso(sumarMeses(gt('2026-01-31')))).toBe('2026-02-28');
    expect(iso(sumarMeses(gt('2028-01-31')))).toBe('2028-02-29');
    expect(iso(sumarMeses(gt('2026-12-15')))).toBe('2027-01-15');
  });
  it('sin ancla reproduce el desfase del Backoffice', () => {
    expect(iso(sumarMeses(sumarMeses(gt('2026-01-31'))))).toBe('2026-03-28');
  });
  it('con ancla vuelve al día de inicio (corrección)', () => {
    expect(iso(sumarMeses(sumarMeses(gt('2026-01-31'), 1, 31), 1, 31))).toBe('2026-03-31');
  });
  it('conserva la hora (medianoche GT)', () => {
    expect(sumarMeses(gt('2026-04-30'), 1).toISOString()).toBe('2026-05-30T06:00:00.000Z');
  });
});
