// Reglas: condiciones (evaluar/bell) + integración con el motor y la campana.
import { describe, it, expect, vi } from 'vitest';
import '../reglas/index.js'; // puebla acciones + reglas
import { ejecutarRegla } from '../motor.js';
import { sincronizarBell } from '../acciones/notificar-bell.js';
import { obtenerRegla } from '../registry.js';
import { aGT } from '../types.js';
import { fakeDb } from './fakeDb.js';

// 1 jul 2026, 08:00 GT (14:00 UTC — la hora del barrido diario)
const AHORA = aGT(new Date('2026-07-01T14:00:00Z'));

const cliente = { nombre: 'Banco Azul' };

describe('fin-proyecto', () => {
  const regla = obtenerRegla('fin-proyecto');
  const proyecto = (fechaFin, extra = {}) => ({
    id: 1, nombre: 'Podcast', tipo: 'PROYECTO', estado: 'ACTIVO', empresaId: 1, clienteId: 1,
    valorTotal: 1000, moneda: 'GTQ', fechaFin: fechaFin && new Date(fechaFin), cliente, ...extra,
  });

  it('email SOLO en los hitos exactos de 7 y 30 días (paridad)', async () => {
    const casos = [
      ['2026-07-08T00:00:00Z', 1], // 7 días
      ['2026-07-31T00:00:00Z', 1], // 30 días
      ['2026-07-20T00:00:00Z', 0], // 19 días: sin email (aunque el bell sí alerta)
    ];
    for (const [fin, esperados] of casos) {
      const db = fakeDb({ modelos: { proyecto: { findMany: async () => [proyecto(fin)] } } });
      const targets = await regla.evaluar({ db, ahora: AHORA, config: {} });
      expect(targets).toHaveLength(esperados);
    }
  });

  it('bell: ≤30 crítica, ≤60 aviso, vencido crítica — claves previas exactas', async () => {
    const db = fakeDb({
      modelos: {
        proyecto: {
          findMany: async () => [
            proyecto('2026-07-20T00:00:00Z', { id: 1 }), // 19 días → crítica
            proyecto('2026-08-25T00:00:00Z', { id: 2 }), // 55 días → aviso
            proyecto('2026-06-20T00:00:00Z', { id: 3 }), // vencido → crítica
          ],
        },
      },
    });
    const alertas = await regla.bell({ db, ahora: AHORA, config: {} });
    expect(alertas.map((a) => [a.clave, a.nivel])).toEqual([
      ['proyecto_por_terminar:1', 'critica'],
      ['proyecto_por_terminar:2', 'aviso'],
      ['proyecto_vencido:3', 'critica'],
    ]);
  });
});

describe('recordatorio-cotizacion', () => {
  const regla = obtenerRegla('recordatorio-cotizacion');
  const cot = (fecha) => ({
    id: 9, numero: 'COT-2026-009', estado: 'ENVIADA', empresaId: 1, moneda: 'GTQ',
    fecha: new Date(fecha), cliente, lineas: [{ cantidad: 1, precioUnitario: 500 }],
  });

  it('hito 5 entre 5 y 9 días; hito 10 desde los 10; nada antes de 5', async () => {
    const casos = [
      ['2026-06-25T14:00:00Z', '5'],  // 6 días
      ['2026-06-18T14:00:00Z', '10'], // 13 días
      ['2026-06-28T14:00:00Z', null], // 3 días
    ];
    for (const [fecha, periodo] of casos) {
      const db = fakeDb({ modelos: { cotizacion: { findMany: async () => [cot(fecha)] } } });
      const targets = await regla.evaluar({ db, ahora: AHORA, config: { hitosDias: [5, 10] } });
      if (periodo === null) expect(targets).toHaveLength(0);
      else expect(targets[0].periodo).toBe(periodo);
    }
  });
});

describe('caja-umbral (reusa kpis: consolidado GTQ)', () => {
  const regla = obtenerRegla('caja-umbral');

  it('alerta solo bajo el umbral; sin umbral configurado no alerta', async () => {
    const kpis = vi.fn().mockResolvedValue({ cajaAcumulada: 500 });
    expect(await regla.bell({ config: { umbralCaja: 1000 }, deps: { kpis } })).toHaveLength(1);
    expect(await regla.bell({ config: { umbralCaja: 400 }, deps: { kpis } })).toHaveLength(0);
    expect(await regla.bell({ config: { umbralCaja: 0 }, deps: { kpis } })).toHaveLength(0);
  });
});

describe('integración: doble barrido + campana', () => {
  it('doble barrido de factura-vencida: UN solo email, bell agregada estable', async () => {
    const regla = obtenerRegla('factura-vencida');
    const cuota = {
      id: 4, numero: 1, descripcion: 'Cuota 1', monto: 100, moneda: 'GTQ', estado: 'PENDIENTE',
      fechaVencimiento: new Date('2026-06-20T00:00:00Z'),
      proyecto: { nombre: 'Podcast', empresaId: 1, cliente },
    };
    const db = fakeDb({
      modelos: {
        cuotaPago: { findMany: async () => [cuota], count: async () => 1 },
      },
    });
    const notificar = vi.fn().mockResolvedValue({ ok: true, enviado: true });
    const iny = { db, log: () => {}, deps: { notificar, barridoEmailsHabilitados: () => true } };

    const r1 = await ejecutarRegla(regla, { ahora: AHORA }, iny);
    const r2 = await ejecutarRegla(regla, { ahora: AHORA }, iny);
    expect(r1.disparadas).toBe(1);
    expect(r2.saltadasIdempotencia).toBe(1);
    expect(notificar).toHaveBeenCalledTimes(1); // el efecto one-shot NO se duplica
  });

  it('campana: reconciliación crea, preserva `leida` y resuelve las que ya no aplican', async () => {
    let cuotasVencidas = 1;
    const db = fakeDb({
      modelos: {
        proyecto: { findMany: async () => [], count: async () => 1 }, // recurrentes activos > 0
        cuotaPago: { findMany: async () => [], count: async () => cuotasVencidas },
        oportunidad: { findMany: async () => [] },
        cotizacion: { findMany: async () => [] },
      },
    });
    const deps = { kpis: async () => ({ cajaAcumulada: 999999 }) };

    await sincronizarBell({ db, ahora: AHORA, deps });
    expect(db._alertas.map((a) => a.clave)).toEqual(['facturas_vencidas']);

    db._alertas[0].leida = true; // el usuario la lee
    await sincronizarBell({ db, ahora: AHORA, deps });
    expect(db._alertas[0].leida).toBe(true); // el upsert NO pisa `leida`

    cuotasVencidas = 0; // condición resuelta
    await sincronizarBell({ db, ahora: AHORA, deps });
    expect(db._alertas).toHaveLength(0); // self-resolve
  });

  it('gate: regla con activa=false desaparece de la campana', async () => {
    const db = fakeDb({
      automatizaciones: [{ reglaKey: 'factura-vencida', empresaId: null, activa: false }],
      modelos: {
        proyecto: { findMany: async () => [], count: async () => 1 },
        cuotaPago: { findMany: async () => [], count: async () => 5 },
        oportunidad: { findMany: async () => [] },
        cotizacion: { findMany: async () => [] },
      },
    });
    await sincronizarBell({ db, ahora: AHORA, deps: { kpis: async () => ({ cajaAcumulada: 999999 }) } });
    expect(db._alertas).toHaveLength(0); // sin la alerta de facturas vencidas
  });

  it('MANUAL: clientes-dormidos devuelve datos y deja rastro en el log', async () => {
    const regla = obtenerRegla('clientes-dormidos');
    const log = vi.fn();
    const db = fakeDb();
    const r = await ejecutarRegla(regla, { manual: true }, {
      db, log, deps: { clientesDormidos: async () => ({ dormidos: [{ id: 1 }], perdidas: [] }) },
    });
    expect(r.disparadas).toBe(1);
    expect(r.resultados[0].datos.dormidos).toHaveLength(1);
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ accion: 'AUTOMATIZACION', usuarioNombre: 'Sistema' }));
  });
});
