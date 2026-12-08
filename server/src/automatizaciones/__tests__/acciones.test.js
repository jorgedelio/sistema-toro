// Un test por handler del registry. Todos los efectos externos (Resend, bell,
// backup, prisma) van mockeados vía deps/fakeDb — cero emails reales.
import { describe, it, expect, vi } from 'vitest';
import enviarEmail from '../acciones/enviar-email.js';
import registrarLog from '../acciones/registrar-log.js';
import generarBackup from '../acciones/generar-backup.js';
import generarCuotas from '../acciones/generar-cuotas.js';
import limpiarLogs from '../acciones/limpiar-logs.js';
import programarRecordatorio from '../acciones/programar-recordatorio.js';
import listarDormidos from '../acciones/listar-dormidos.js';
import { fakeDb } from './fakeDb.js';

// El gate de barrido (AUTOMATIZACIONES_BARRIDO_EMAIL_ENABLED, por regla) se
// prueba en endurecimiento.test.js. Estas acciones se prueban como
// transaccionales (sin regla gateBarrido) o con el gate encendido.
const ON = { barridoEmailsHabilitados: () => true };

describe('enviar-email', () => {
  it('delega en notificar() con el tipo de evento (respeta toggles) y reporta ok', async () => {
    const notificar = vi.fn().mockResolvedValue({ ok: true, enviado: true });
    const r = await enviarEmail({ payload: { tipoEvento: 'facturaVencida', subject: 'S', titulo: 'T' }, deps: { notificar, ...ON } });
    expect(notificar).toHaveBeenCalledWith('facturaVencida', expect.objectContaining({ subject: 'S', titulo: 'T' }));
    expect(r.ok).toBe(true);
  });

  it('propaga el fallo si el envío falla (FAILED en el ledger → reintento)', async () => {
    const notificar = vi.fn().mockResolvedValue({ ok: false, motivo: 'API caída' });
    const r = await enviarEmail({ payload: { tipoEvento: 'x' }, deps: { notificar, ...ON } });
    expect(r.ok).toBe(false);
    expect(r.error).toBe('API caída');
  });
});

describe('registrar-log', () => {
  it('escribe la entrada como Sistema', async () => {
    const log = vi.fn();
    const r = await registrarLog({ payload: { accion: 'X', entidadTipo: 'SISTEMA' }, deps: { log } });
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ usuarioNombre: 'Sistema', accion: 'X' }));
    expect(r.ok).toBe(true);
  });
});

describe('generar-backup', () => {
  it('backup exitoso y reciente: no alerta', async () => {
    const notificar = vi.fn();
    const verificarBackup = vi.fn().mockResolvedValue({ ok: true, horasDesdeUltimoBackup: 0, mensaje: 'ok' });
    const r = await generarBackup({ deps: { verificarBackup, notificar, ...ON } });
    expect(r.ok).toBe(true);
    expect(notificar).not.toHaveBeenCalled();
  });

  it('backup fallido: alerta por email y devuelve FAILED (permite reintento)', async () => {
    const notificar = vi.fn().mockResolvedValue({ ok: true });
    const verificarBackup = vi.fn().mockResolvedValue({ ok: false, horasDesdeUltimoBackup: null, mensaje: 'error R2' });
    const r = await generarBackup({ deps: { verificarBackup, notificar, ...ON } });
    expect(notificar).toHaveBeenCalledWith('alertaBackup', expect.anything());
    expect(r.ok).toBe(false);
  });

});

describe('generar-cuotas / limpiar-logs', () => {
  it('delegan en los servicios existentes', async () => {
    const generarCuotasRecurrentes = vi.fn();
    const limpiarLogsAntiguos = vi.fn();
    expect((await generarCuotas({ deps: { generarCuotasRecurrentes } })).ok).toBe(true);
    expect((await limpiarLogs({ deps: { limpiarLogsAntiguos } })).ok).toBe(true);
    expect(generarCuotasRecurrentes).toHaveBeenCalledTimes(1);
    expect(limpiarLogsAntiguos).toHaveBeenCalledTimes(1);
  });
});

describe('programar-recordatorio', () => {
  const baseReal = new Date('2026-07-16T15:00:00Z');
  const oportunidadDb = (opo) => {
    const updates = [];
    const db = fakeDb({
      modelos: {
        oportunidad: {
          findUnique: async () => opo,
          update: async ({ data }) => { updates.push(data); return { ...opo, ...data }; },
        },
      },
    });
    return { db, updates };
  };

  it('kanban (forzar=true): siempre reinicia la ventana de 5 días', async () => {
    const opo = { id: 7, etapa: 'COTIZACION_ENVIADA', fechaRecordatorio: new Date('2026-07-01T00:00:00Z') };
    const { db, updates } = oportunidadDb(opo);
    const r = await programarRecordatorio({ db, config: {}, payload: { oportunidadId: 7, forzar: true }, deps: { ahoraReal: () => baseReal } });
    expect(r.ok).toBe(true);
    expect(updates).toHaveLength(1);
    expect(updates[0].fechaRecordatorio.toISOString()).toBe('2026-07-21T15:00:00.000Z'); // +5 días exactos
  });

  it('rutas (forzar=false, flag on): no pisa un recordatorio existente ni etapas ajenas', async () => {
    const conRecordatorio = { id: 7, etapa: 'COTIZACION_ENVIADA', fechaRecordatorio: new Date() };
    const { db: db1, updates: u1 } = oportunidadDb(conRecordatorio);
    await programarRecordatorio({ db: db1, config: {}, payload: { oportunidadId: 7, forzar: false }, deps: { ahoraReal: () => baseReal, ...ON } });
    expect(u1).toHaveLength(0);

    const otraEtapa = { id: 7, etapa: 'REUNION_AGENDADA', fechaRecordatorio: null };
    const { db: db2, updates: u2 } = oportunidadDb(otraEtapa);
    await programarRecordatorio({ db: db2, config: {}, payload: { oportunidadId: 7, forzar: false }, deps: { ahoraReal: () => baseReal, ...ON } });
    expect(u2).toHaveLength(0);
  });

  it('config.diasRecordatorio es tuneable', async () => {
    const opo = { id: 7, etapa: 'COTIZACION_ENVIADA', fechaRecordatorio: null };
    const { db, updates } = oportunidadDb(opo);
    await programarRecordatorio({ db, config: { diasRecordatorio: 10 }, payload: { oportunidadId: 7, forzar: false }, deps: { ahoraReal: () => baseReal, ...ON } });
    expect(updates[0].fechaRecordatorio.toISOString()).toBe('2026-07-26T15:00:00.000Z');
  });
});

describe('listar-dormidos', () => {
  it('devuelve la lista de reactivación (paridad: delega en claude.js)', async () => {
    const clientesDormidos = vi.fn().mockResolvedValue({ dormidos: [{ id: 1 }], perdidas: [] });
    const r = await listarDormidos({ deps: { clientesDormidos } });
    expect(r.ok).toBe(true);
    expect(r.datos.dormidos).toHaveLength(1);
  });
});
