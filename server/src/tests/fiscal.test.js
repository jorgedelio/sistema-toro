import { describe, it, expect } from 'vitest';
import { calcularImpuestos, calcularUtilidad, aGTQ } from '../services/fiscal.js';

describe('Lógica fiscal Guatemala', () => {
  it('Q10,000 con IVA incluido', () => {
    const r = calcularImpuestos(10000);
    expect(r.iva).toBe(1071.43);
    expect(r.base).toBe(8928.57);
    expect(r.isr).toBe(446.43);
  });

  it('Q11,200 (caso exacto sin redondeo)', () => {
    const r = calcularImpuestos(11200);
    expect(r.iva).toBe(1200);
    expect(r.base).toBe(10000);
    expect(r.isr).toBe(500);
  });

  it('utilidad neta = precio − costos − IVA − ISR', () => {
    const r = calcularUtilidad(11200, 3000);
    expect(r.utilidad).toBe(11200 - 3000 - 1200 - 500); // 6500
    expect(r.margen).toBe(58.04);
  });

  it('utilidad con overhead', () => {
    const r = calcularUtilidad(11200, 3000, 500);
    expect(r.utilidad).toBe(6000);
  });

  it('precio cero no rompe', () => {
    const r = calcularUtilidad(0, 0);
    expect(r.utilidad).toBe(0);
    expect(r.margen).toBe(0);
  });

  it('conversión USD→GTQ con tipo de cambio 7.80', () => {
    expect(aGTQ(100, 'USD', 7.8)).toBe(780);
    expect(aGTQ(100, 'GTQ', 7.8)).toBe(100);
  });
});
