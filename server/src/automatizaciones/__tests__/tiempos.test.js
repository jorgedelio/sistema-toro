// Aritmética de fechas en zona Guatemala (UTC-6): bordes de medianoche GT,
// último día real del mes y claves de dedupe.
import { describe, it, expect } from 'vitest';
import { aGT, claveDiaGT, claveMesGT, claveSemanaGT, ultimoDiaMesGT, diasHasta } from '../types.js';

describe('último día del mes (real, no día 30 fijo)', () => {
  it('junio → 30, julio → 31, febrero bisiesto → 29, febrero normal → 28', () => {
    expect(ultimoDiaMesGT(2026, 5).toISOString()).toBe('2026-06-30T06:00:00.000Z'); // 00:00 GT
    expect(ultimoDiaMesGT(2026, 6).toISOString()).toBe('2026-07-31T06:00:00.000Z');
    expect(ultimoDiaMesGT(2028, 1).toISOString()).toBe('2028-02-29T06:00:00.000Z'); // bisiesto
    expect(ultimoDiaMesGT(2026, 1).toISOString()).toBe('2026-02-28T06:00:00.000Z');
  });

  it('el instante generado es medianoche GT del último día (no corre el día en GT)', () => {
    const v = ultimoDiaMesGT(2026, 6); // 31 jul 2026 00:00 GT
    expect(claveDiaGT(aGT(v))).toBe('2026-07-31'); // en GT sigue siendo día 31
  });
});

describe('claves de dedupe alrededor de medianoche GT', () => {
  // Medianoche GT = 06:00 UTC. Un instante antes aún es el día anterior en GT.
  it('claveDiaGT: 05:59Z es el día anterior GT; 06:00Z ya es el nuevo día', () => {
    expect(claveDiaGT(aGT(new Date('2026-07-16T05:59:00Z')))).toBe('2026-07-15');
    expect(claveDiaGT(aGT(new Date('2026-07-16T06:00:00Z')))).toBe('2026-07-16');
  });

  it('claveMesGT: la medianoche GT de fin de mes no adelanta el mes', () => {
    expect(claveMesGT(aGT(new Date('2026-08-01T05:59:00Z')))).toBe('2026-07'); // aún 31 jul GT
    expect(claveMesGT(aGT(new Date('2026-08-01T06:00:00Z')))).toBe('2026-08');
  });

  it('claveSemanaGT: semana ISO estable de lunes a domingo GT', () => {
    // Lunes 13 jul 2026 GT
    expect(claveSemanaGT(aGT(new Date('2026-07-13T06:00:00Z')))).toBe('2026-W29');
    // Domingo 19 jul GT (23:59) sigue en la misma semana; lunes 20 GT pasa a la siguiente
    expect(claveSemanaGT(aGT(new Date('2026-07-20T05:59:00Z')))).toBe('2026-W29');
    expect(claveSemanaGT(aGT(new Date('2026-07-20T06:00:00Z')))).toBe('2026-W30');
  });
});

describe('"termina en 30 días" alrededor de medianoche GT', () => {
  // Modela el uso real de las reglas: fecha CRUDA de la DB (los date-inputs se
  // guardan como medianoche UTC y representan un día calendario GT) comparada
  // contra `ahora` GT-normalizado. El corrimiento de -6h de ahora equivale a
  // interpretar esa medianoche UTC como medianoche GT (el fix del off-by-one).
  const fechaFin = new Date('2026-07-31T00:00:00Z'); // "31 de julio" guardado por la UI

  it('a las 00:00 GT del 1 jul faltan exactamente 30 días', () => {
    const ahora = aGT(new Date('2026-07-01T06:00:00Z')); // 1 jul 00:00 GT
    expect(diasHasta(fechaFin, ahora)).toBe(30);
  });

  it('un minuto antes de medianoche GT todavía cuenta el día anterior (sin off-by-one)', () => {
    const ahora = aGT(new Date('2026-07-01T05:59:00Z')); // 30 jun 23:59 GT
    expect(diasHasta(fechaFin, ahora)).toBe(31);
  });

  it('vencido: un día después de la fecha da negativo', () => {
    const ahora = aGT(new Date('2026-08-01T06:00:00Z')); // 1 ago 00:00 GT
    expect(diasHasta(fechaFin, ahora)).toBe(-1);
  });
});
