// Motor: idempotencia, gate default-active y aislamiento de fallas.
import { describe, it, expect, vi } from 'vitest';
import '../acciones/index.js'; // puebla el registry de acciones
import { ejecutarRegla } from '../motor.js';
import { ACCION, TRIGGER, ahoraGT } from '../types.js';
import { fakeDb } from './fakeDb.js';

// Regla de prueba: dispara la acción registrar-log sobre targets fijos.
const reglaPrueba = (targets, extra = {}) => ({
  key: 'regla-prueba',
  trigger: TRIGGER.CRON,
  accion: ACCION.REGISTRAR_LOG,
  entidadTipo: 'SISTEMA',
  evaluar: async () => targets,
  ...extra,
});

const target = { entidadId: '1', periodo: '2026-07', payload: { accion: 'X', entidadTipo: 'SISTEMA' } };

describe('motor — idempotencia', () => {
  it('dos corridas seguidas del barrido NO duplican el disparo', async () => {
    const db = fakeDb();
    const efecto = vi.fn();
    const regla = reglaPrueba([target]);
    const iny = { db, log: () => {}, deps: { log: efecto } };

    const r1 = await ejecutarRegla(regla, { ahora: ahoraGT() }, iny);
    const r2 = await ejecutarRegla(regla, { ahora: ahoraGT() }, iny);

    expect(r1.disparadas).toBe(1);
    expect(r2.disparadas).toBe(0);
    expect(r2.saltadasIdempotencia).toBe(1);
    expect(efecto).toHaveBeenCalledTimes(1);
    expect(db._ejecuciones).toHaveLength(1);
    expect(db._ejecuciones[0].status).toBe('SUCCESS');
  });

  it('un FAILED previo permite reintentar (y el SUCCESS posterior cierra)', async () => {
    const db = fakeDb();
    const efecto = vi.fn()
      .mockImplementationOnce(() => { throw new Error('boom'); })
      .mockImplementation(() => {});
    const regla = reglaPrueba([target]);
    const iny = { db, log: () => {}, deps: { log: efecto } };

    const r1 = await ejecutarRegla(regla, {}, iny);
    expect(r1.fallidas).toBe(1);
    expect(db._ejecuciones[0].status).toBe('FAILED');

    const r2 = await ejecutarRegla(regla, {}, iny);
    expect(r2.disparadas).toBe(1);
    expect(db._ejecuciones).toHaveLength(1); // misma fila, sobrescrita
    expect(db._ejecuciones[0].status).toBe('SUCCESS');
  });

  it('idempotente:false no usa el ledger (eventos inmediatos, listados)', async () => {
    const db = fakeDb();
    const efecto = vi.fn();
    const regla = reglaPrueba([target], { idempotente: false });
    const iny = { db, log: () => {}, deps: { log: efecto } };

    await ejecutarRegla(regla, {}, iny);
    await ejecutarRegla(regla, {}, iny);
    expect(efecto).toHaveBeenCalledTimes(2);
    expect(db._ejecuciones).toHaveLength(0);
  });
});

describe('motor — gate activa/inactiva', () => {
  it('sin fila en Automatizacion la regla se considera ACTIVA (default-active)', async () => {
    const db = fakeDb(); // sin filas
    const efecto = vi.fn();
    const r = await ejecutarRegla(reglaPrueba([target]), {}, { db, log: () => {}, deps: { log: efecto } });
    expect(r.disparadas).toBe(1);
  });

  it('con Automatizacion.activa=false la regla NO dispara', async () => {
    const db = fakeDb({ automatizaciones: [{ reglaKey: 'regla-prueba', empresaId: null, activa: false }] });
    const efecto = vi.fn();
    const r = await ejecutarRegla(reglaPrueba([target]), {}, { db, log: () => {}, deps: { log: efecto } });
    expect(r.saltadasGate).toBe(1);
    expect(r.disparadas).toBe(0);
    expect(efecto).not.toHaveBeenCalled();
  });

  it('empresa única: una fila heredada por empresa ya no apaga targets (solo decide la global)', async () => {
    const db = fakeDb({ automatizaciones: [{ reglaKey: 'regla-prueba', empresaId: 2, activa: false }] });
    const efecto = vi.fn();
    const targets = [
      { ...target, entidadId: '1', empresaId: 1 },
      { ...target, entidadId: '2', empresaId: 2 },
    ];
    const r = await ejecutarRegla(reglaPrueba(targets), {}, { db, log: () => {}, deps: { log: efecto } });
    expect(r.disparadas).toBe(2);
    expect(r.saltadasGate).toBe(0);
  });
});

describe('motor — aislamiento de fallas', () => {
  it('un target que falla no frena el resto del barrido', async () => {
    const db = fakeDb();
    const efecto = vi.fn()
      .mockImplementationOnce(() => { throw new Error('falla el primero'); })
      .mockImplementation(() => {});
    const targets = [
      { ...target, entidadId: 'a' },
      { ...target, entidadId: 'b' },
    ];
    const r = await ejecutarRegla(reglaPrueba(targets), {}, { db, log: () => {}, deps: { log: efecto } });
    expect(r.fallidas).toBe(1);
    expect(r.disparadas).toBe(1);
  });

  it('config de Automatizacion es override ADITIVO sobre la base de la regla', async () => {
    const db = fakeDb({ automatizaciones: [{ reglaKey: 'regla-prueba', empresaId: null, activa: true, config: { umbral: 99 } }] });
    let configVista;
    const regla = reglaPrueba([target], {
      configBase: async () => ({ umbral: 1, otro: 'base' }),
      evaluar: async ({ config }) => { configVista = config; return []; },
    });
    await ejecutarRegla(regla, {}, { db, log: () => {} });
    expect(configVista).toEqual({ umbral: 99, otro: 'base' }); // override gana, lo no tocado queda
  });
});
