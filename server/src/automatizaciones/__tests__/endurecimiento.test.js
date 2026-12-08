// Propiedades de endurecimiento post-revisión: backfill parcial 5/10, orden
// ledger/efecto, carrera de @@unique y gate de emails para deploy.
import { describe, it, expect, vi } from 'vitest';
import '../reglas/index.js';
import { ejecutarRegla } from '../motor.js';
import { obtenerRegla } from '../registry.js';
import { ACCION, TRIGGER, aGT } from '../types.js';
import enviarEmail from '../acciones/enviar-email.js';
import programarRecordatorio from '../acciones/programar-recordatorio.js';
import { fakeDb } from './fakeDb.js';

const AHORA = aGT(new Date('2026-07-01T14:00:00Z'));
const ON = { barridoEmailsHabilitados: () => true };
const OFF = { barridoEmailsHabilitados: () => false };

describe('1. backfill parcial de hitos (avisoSeguimiento=5 → solo periodo "5")', () => {
  it('cotización con hito 5 en el ledger pero SIN hito 10 → el barrido dispara el de 10', async () => {
    const regla = obtenerRegla('recordatorio-cotizacion');
    const cot = {
      id: 42, numero: 'COT-2026-042', estado: 'ENVIADA', empresaId: 1, moneda: 'GTQ',
      fecha: new Date('2026-06-19T14:00:00Z'), // 12 días → hito 10
      cliente: { nombre: 'Banco Azul' }, lineas: [{ cantidad: 1, precioUnitario: 100 }],
    };
    const db = fakeDb({ modelos: { cotizacion: { findMany: async () => [cot] } } });
    // Estado que deja el backfill para avisoSeguimiento = 5 (Int, umbral >= 5 pero NO >= 10)
    db._ejecuciones.push({ reglaKey: 'recordatorio-cotizacion', entidadId: '42', periodo: '5', status: 'SUCCESS' });

    const notificar = vi.fn().mockResolvedValue({ ok: true, enviado: true });
    const r = await ejecutarRegla(regla, { ahora: AHORA }, { db, log: () => {}, deps: { notificar, ...ON } });

    expect(r.disparadas).toBe(1); // el hito 10 SÍ dispara
    expect(notificar).toHaveBeenCalledTimes(1);
    expect(db._ejecuciones.map((e) => e.periodo).sort()).toEqual(['10', '5']); // el 5 quedó intacto
  });
});

describe('2. orden ledger/efecto en ejecutarRegla', () => {
  const reglaEmail = (targets) => ({
    key: 'regla-email', trigger: TRIGGER.CRON, accion: ACCION.ENVIAR_EMAIL, entidadTipo: 'SISTEMA',
    evaluar: async () => targets,
  });
  const target = { entidadId: '1', periodo: 'unico', payload: { tipoEvento: 'x', subject: 'S' } };

  it('email que falla NO deja fila SUCCESS (queda FAILED y reintentable)', async () => {
    const db = fakeDb();
    const notificar = vi.fn().mockResolvedValue({ ok: false, motivo: 'Resend caído' });
    const r = await ejecutarRegla(reglaEmail([target]), {}, { db, log: () => {}, deps: { notificar, ...ON } });
    expect(r.fallidas).toBe(1);
    expect(db._ejecuciones).toHaveLength(1);
    expect(db._ejecuciones[0].status).toBe('FAILED');
    expect(db._ejecuciones[0].status).not.toBe('SUCCESS');
  });

  it('violación del @@unique al escribir el ledger tras el envío: se captura, no tira ni marca FAILED', async () => {
    const db = fakeDb();
    // Simula la carrera: el upsert del ledger lanza P2002 (otro proceso ya escribió)
    db.automatizacionEjecucion.upsert = vi.fn().mockRejectedValue(Object.assign(new Error('Unique constraint failed'), { code: 'P2002' }));
    const notificar = vi.fn().mockResolvedValue({ ok: true, enviado: true });
    const r = await ejecutarRegla(reglaEmail([target]), {}, { db, log: () => {}, deps: { notificar, ...ON } });
    expect(r.disparadas).toBe(1); // el efecto corrió y se cuenta
    expect(r.fallidas).toBe(0);   // la carrera del ledger NO se reporta como falla
  });

  it('si la acción lanza pero otro proceso ya dejó SUCCESS, el catch NO lo pisa con FAILED', async () => {
    const db = fakeDb();
    db._ejecuciones.push({ reglaKey: 'regla-email', entidadId: '1', periodo: 'unico', status: 'SUCCESS' });
    // Sin previa en el findUnique inicial no habría skip… forzamos el escenario:
    // la lectura inicial no ve la fila (carrera), la acción lanza, y el catch relee.
    const original = db.automatizacionEjecucion.findUnique;
    let llamada = 0;
    db.automatizacionEjecucion.findUnique = async (args) => (++llamada === 1 ? null : original(args));
    const notificar = vi.fn().mockRejectedValue(new Error('timeout'));
    await ejecutarRegla(reglaEmail([target]), {}, { db, log: () => {}, deps: { notificar, ...ON } });
    expect(db._ejecuciones[0].status).toBe('SUCCESS'); // intacto
  });
});

describe('3. gate de barrido (AUTOMATIZACIONES_BARRIDO_EMAIL_ENABLED) — por regla, no global', () => {
  const cuotaVencida = {
    id: 4, numero: 1, monto: 100, moneda: 'GTQ', estado: 'PENDIENTE',
    fechaVencimiento: new Date('2026-06-20T00:00:00Z'),
    proyecto: { nombre: 'Podcast', empresaId: 1, cliente: { nombre: 'Banco Azul' } },
  };
  const cuotaPagada = {
    id: 4, numero: 1, descripcion: 'Cuota 1', monto: 100, moneda: 'GTQ',
    fechaPago: new Date('2026-07-01T00:00:00Z'),
    proyecto: { id: 1, nombre: 'Podcast', empresaId: 1, cliente: { nombre: 'Banco Azul' } },
  };

  it('default (sin la variable): el gate está apagado para las reglas gateBarrido', async () => {
    const notificar = vi.fn();
    const r = await enviarEmail({ payload: { tipoEvento: 'facturaVencida', subject: 'S' }, deps: { notificar }, regla: { gateBarrido: true } });
    expect(notificar).not.toHaveBeenCalled();
    expect(r).toEqual({ ok: true, suprimido: true });
  });

  it('(a) barrido OFF: recordatorio/vencida NO envían, pero factura-pagada (transaccional) SÍ', async () => {
    const notificar = vi.fn().mockResolvedValue({ ok: true, enviado: true });
    const log = vi.fn();

    // Barridas gateadas: factura-vencida no envía
    const dbVencida = fakeDb({ modelos: { cuotaPago: { findMany: async () => [cuotaVencida], count: async () => 1 } } });
    await ejecutarRegla(obtenerRegla('factura-vencida'), { ahora: AHORA }, { db: dbVencida, log, deps: { notificar, ...OFF } });
    expect(notificar).not.toHaveBeenCalled();

    // recordatorio-cotizacion tampoco
    const cot = {
      id: 9, numero: 'COT-9', estado: 'ENVIADA', empresaId: 1, moneda: 'GTQ',
      fecha: new Date('2026-06-25T14:00:00Z'), cliente: { nombre: 'Banco Azul' }, lineas: [],
    };
    const dbCot = fakeDb({ modelos: { cotizacion: { findMany: async () => [cot] } } });
    await ejecutarRegla(obtenerRegla('recordatorio-cotizacion'), { ahora: AHORA }, { db: dbCot, log, deps: { notificar, ...OFF } });
    expect(notificar).not.toHaveBeenCalled();

    // Transaccional event-driven: factura-pagada SÍ envía con el gate apagado
    const dbPago = fakeDb({ modelos: { cuotaPago: { findUnique: async () => cuotaPagada } } });
    const r = await ejecutarRegla(obtenerRegla('factura-pagada'), { payload: { cuotaId: 4 } }, { db: dbPago, log, deps: { notificar, ...OFF } });
    expect(notificar).toHaveBeenCalledTimes(1);
    expect(notificar).toHaveBeenCalledWith('facturaPagada', expect.anything());
    expect(r.disparadas).toBe(1);
  });

  it('(b) barrido OFF: el ledger y el log se escriben igual (evalúa, no envía)', async () => {
    const db = fakeDb({ modelos: { cuotaPago: { findMany: async () => [cuotaVencida], count: async () => 1 } } });
    const notificar = vi.fn();
    const log = vi.fn();
    const r = await ejecutarRegla(obtenerRegla('factura-vencida'), { ahora: AHORA }, { db, log, deps: { notificar, ...OFF } });
    expect(notificar).not.toHaveBeenCalled();          // cero envíos de barrido
    expect(r.disparadas).toBe(1);                      // evalúa y procesa
    expect(db._ejecuciones[0].status).toBe('SUCCESS'); // ledger escrito
    expect(log).toHaveBeenCalled();                    // rastro en LogActividad
  });

  it('(c) encender el gate luego NO produce ráfaga retroactiva (el ledger ya tiene las filas)', async () => {
    const db = fakeDb({ modelos: { cuotaPago: { findMany: async () => [cuotaVencida], count: async () => 1 } } });
    const notificar = vi.fn().mockResolvedValue({ ok: true, enviado: true });
    const regla = obtenerRegla('factura-vencida');

    // Primer barrido con gate OFF: suprime pero deja SUCCESS
    await ejecutarRegla(regla, { ahora: AHORA }, { db, log: () => {}, deps: { notificar, ...OFF } });
    expect(notificar).not.toHaveBeenCalled();

    // Se enciende el gate: el mismo target ya está en el ledger → skip, cero emails
    const r = await ejecutarRegla(regla, { ahora: AHORA }, { db, log: () => {}, deps: { notificar, ...ON } });
    expect(r.saltadasIdempotencia).toBe(1);
    expect(notificar).not.toHaveBeenCalled();
  });

  it('con el gate ON las reglas gateadas envían normalmente', async () => {
    const notificar = vi.fn().mockResolvedValue({ ok: true, enviado: true });
    const r = await enviarEmail({ payload: { tipoEvento: 'x', subject: 'S' }, deps: { notificar, ...ON }, regla: { gateBarrido: true } });
    expect(notificar).toHaveBeenCalledTimes(1);
    expect(r.ok).toBe(true);
  });
});

describe('4. guard ENVIADA por rutas = comportamiento nuevo, detrás del flag', () => {
  const opoDb = (opo) => {
    const updates = [];
    const db = fakeDb({ modelos: { oportunidad: { findUnique: async () => opo, update: async ({ data }) => updates.push(data) } } });
    return { db, updates };
  };
  const base = { id: 7, etapa: 'COTIZACION_ENVIADA', fechaRecordatorio: null };
  const deps = { ahoraReal: () => new Date('2026-07-16T15:00:00Z') };

  it('forzar=false + gate off (default): NO programa — paridad estricta', async () => {
    const { db, updates } = opoDb(base);
    const r = await programarRecordatorio({ db, config: {}, payload: { oportunidadId: 7, forzar: false }, deps: { ...deps, ...OFF } });
    expect(updates).toHaveLength(0);
    expect(r.suprimido).toBe(true);
  });

  it('forzar=false + gate on: programa (comportamiento nuevo habilitado)', async () => {
    const { db, updates } = opoDb(base);
    await programarRecordatorio({ db, config: {}, payload: { oportunidadId: 7, forzar: false }, deps: { ...deps, ...ON } });
    expect(updates).toHaveLength(1);
  });

  it('kanban (forzar=true) + gate off: SIEMPRE programa — es paridad, no depende del gate', async () => {
    const { db, updates } = opoDb(base);
    await programarRecordatorio({ db, config: {}, payload: { oportunidadId: 7, forzar: true }, deps: { ...deps, ...OFF } });
    expect(updates).toHaveLength(1);
  });
});
