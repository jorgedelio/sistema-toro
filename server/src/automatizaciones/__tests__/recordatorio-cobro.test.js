// Secuencia de cobranza (Fase 2B): regla recordatorio-cobro (a4 del Backoffice),
// textos de §1.4 y el ciclo financiero. Fechas simuladas, datos inventados.
import { describe, it, expect, afterEach } from 'vitest';
import '../reglas/index.js'; // puebla acciones + reglas
import { ejecutarRegla } from '../motor.js';
import { obtenerRegla } from '../registry.js';
import { aGT, DIA_MS } from '../types.js';
import { ORDEN_CICLO } from '../reglas/ciclo-financiero.js';
import { fakeDb } from './fakeDb.js';
import {
  textoRecordatorio, textoEstadoCuenta, secuenciaDe, diasDeAtraso, etapasPorPreparar,
} from '../../services/mensajes.js';

const regla = obtenerRegla('recordatorio-cobro');
const ciclo = obtenerRegla('ciclo-financiero');
const sinLog = { log: () => {} };

// Vence el 10 mar 2026 (medianoche GT = 06:00Z, como se guardan los vencimientos)
const VENCE = new Date('2026-03-10T06:00:00Z');
// Las 7:00 GT del día que está `d` días después del vencimiento
const dia = (d) => aGT(new Date(VENCE.getTime() + d * DIA_MS + 7 * 3600 * 1000));

const cliente = { id: 7, nombre: 'Café Inventado', contacto: 'Ana', email: 'ana@ejemplo.test', telefono: '55550000' };

function cuota(extra = {}) {
  return {
    id: 41, monto: 1500, moneda: 'GTQ', estado: 'PENDIENTE', eliminado: false,
    descripcion: 'Fee marzo', fechaVencimiento: VENCE, cobros: [],
    proyecto: { nombre: 'Redes', cliente }, ...extra,
  };
}

function dbCon(cuotas) {
  const mensajes = [];
  const db = fakeDb({
    modelos: {
      cuotaPago: {
        findMany: async ({ where = {} } = {}) => cuotas.filter((c) => !c.eliminado && c.estado !== 'PAGADA' && (!where.id || c.id === where.id)),
      },
      mensajePreparado: {
        create: async ({ data }) => { const m = { id: mensajes.length + 1, ...data }; mensajes.push(m); return m; },
        count: async () => mensajes.length,
      },
    },
  });
  db._mensajes = mensajes;
  return db;
}

const marcas = (db) => db._ejecuciones.filter((e) => e.reglaKey === 'recordatorio-cobro' && e.status === 'SUCCESS').map((e) => e.periodo).sort();

describe('textos (plantillas §1.4)', () => {
  const cuenta = { saldo: 1500, moneda: 'GTQ', concepto: 'Redes · Fee marzo', fechaVencimiento: VENCE };

  it('recordatorio: vence el / vence hoy / venció hace N días', () => {
    expect(textoRecordatorio({ cliente, cuenta, late: -3 })).toBe(
      'Hola Ana, le saludamos de TORO Content Factory. Le recordamos que el pago de Q1,500.00 (Redes · Fee marzo) vence el 10 mar. Si ya realizó el pago, por favor envíenos la boleta. ¡Gracias!');
    expect(textoRecordatorio({ cliente, cuenta, late: 0 })).toContain('(Redes · Fee marzo) vence hoy. Si ya');
    expect(textoRecordatorio({ cliente, cuenta, late: 15 })).toContain('venció el 10 mar (hace 15 días).');
    expect(textoRecordatorio({ cliente, cuenta, late: 1 })).toContain('(hace 1 día).');
  });

  it('sin contacto saluda con el nombre del cliente', () => {
    expect(textoRecordatorio({ cliente: { ...cliente, contacto: null }, cuenta, late: 0 })).toMatch(/^Hola Café Inventado, /);
  });

  it('estado de cuenta: líneas separadas por «; » y total', () => {
    const cuentas = [
      cuenta,
      { saldo: 250.5, moneda: 'GTQ', concepto: 'Sesión de fotos', fechaVencimiento: new Date('2026-04-01T06:00:00Z') },
    ];
    expect(textoEstadoCuenta({ cliente, cuentas })).toBe(
      'Hola Ana, le compartimos su estado de cuenta con TORO Content Factory: Redes · Fee marzo Q1,500.00, vence 10 mar; Sesión de fotos Q250.50, vence 1 abr. Total pendiente: Q1,750.50. ¡Gracias!');
  });

  it('estado de cuenta con dos monedas suma cada una aparte', () => {
    const cuentas = [cuenta, { saldo: 100, moneda: 'USD', concepto: 'Pauta', fechaVencimiento: VENCE }];
    expect(textoEstadoCuenta({ cliente, cuentas })).toContain('Total pendiente: Q1,500.00 + $100.00.');
  });
});

describe('secuencia y siguiente paso (F6)', () => {
  it('días de atraso por día calendario GT', () => {
    expect(diasDeAtraso(VENCE, dia(-3))).toBe(-3);
    expect(diasDeAtraso(VENCE, dia(0))).toBe(0);
    // 23:30 GT del día del vencimiento: todavía «vence hoy»
    expect(diasDeAtraso(VENCE, aGT(new Date('2026-03-11T05:30:00Z')))).toBe(0);
    expect(diasDeAtraso(VENCE, dia(1))).toBe(1);
  });

  it('una cuenta capturada a mano (medianoche UTC) vence el mismo día', () => {
    const aMano = new Date('2026-03-10T00:00:00Z');
    expect(diasDeAtraso(aMano, dia(0))).toBe(0);
    expect(diasDeAtraso(aMano, aGT(new Date('2026-03-11T05:30:00Z')))).toBe(0); // 23:30 GT
    expect(textoRecordatorio({ cliente, cuenta: { saldo: 1, moneda: 'GTQ', concepto: 'X', fechaVencimiento: aMano }, late: -3 })).toContain('vence el 10 mar.');
  });

  it('siguiente paso: fecha, próximo ciclo o escalar', () => {
    expect(secuenciaDe({ fechaVencimiento: VENCE, late: -10, marcadas: new Set() }).siguientePaso).toBe('Recordatorio 7 mar');
    expect(secuenciaDe({ fechaVencimiento: VENCE, late: 2, marcadas: new Set([-3, 0]) }).siguientePaso).toBe('Recordatorio 17 mar');
    expect(secuenciaDe({ fechaVencimiento: VENCE, late: 0, marcadas: new Set([-3]) }).siguientePaso).toBe('Se prepara en el próximo ciclo');
    expect(secuenciaDe({ fechaVencimiento: VENCE, late: 40, marcadas: new Set([-3, 0, 7, 15, 30]) }).siguientePaso).toBe('Escalar: llamada de Gerencia');
  });

  it('relleno = preparada, resaltada = debida', () => {
    const { etapas } = secuenciaDe({ fechaVencimiento: VENCE, late: 8, marcadas: new Set([-3, 0]) });
    expect(etapas.map((e) => (e.preparada ? 'P' : e.debida ? 'D' : '-')).join('')).toBe('PPD--');
  });

  it('cuenta descubierta tarde: prepara la última y marca las anteriores (F4)', () => {
    expect(etapasPorPreparar(20, new Set())).toEqual({ preparar: 15, marcar: [-3, 0, 7] });
    expect(etapasPorPreparar(20, new Set([-3, 0, 7, 15]))).toBeNull();
    expect(etapasPorPreparar(-4, new Set())).toBeNull();
  });
});

describe('regla recordatorio-cobro con fechas simuladas', () => {
  it('cada etapa se prepara en su día, una sola vez, con su canal', async () => {
    const db = dbCon([cuota()]);
    const preparados = [];
    for (let d = -6; d <= 40; d++) {
      // dos corridas por día: la segunda no debe repetir nada
      for (let vez = 0; vez < 2; vez++) {
        const antes = db._mensajes.length;
        await ejecutarRegla(regla, { ahora: dia(d) }, { db, ...sinLog });
        for (const m of db._mensajes.slice(antes)) preparados.push([d, m.etapa, m.canal]);
      }
    }
    expect(preparados).toEqual([
      [-3, '-3', 'CORREO'],
      [0, '0', 'CORREO'],
      [7, '7', 'WHATSAPP_CORREO'],
      [15, '15', 'WHATSAPP_CORREO'],
      [30, '30', 'WHATSAPP_CORREO'],
    ]);
    expect(db._mensajes[0]).toMatchObject({ tipo: 'RECORDATORIO', entidadTipo: 'FACTURA', entidadId: 41, clienteId: 7, para: 'Café Inventado', creadoPor: 'Sistema' });
  });

  it('descubierta a los 20 días: un solo mensaje (+15) y las anteriores marcadas', async () => {
    const db = dbCon([cuota()]);
    const r = await ejecutarRegla(regla, { ahora: dia(20) }, { db, ...sinLog });
    expect(r.disparadas).toBe(1); // las etapas solo marcadas no cuentan como acción
    expect(db._mensajes.map((m) => m.etapa)).toEqual(['15']);
    expect(db._mensajes[0].texto).toContain('venció el 10 mar (hace 20 días)');
    expect(marcas(db)).toEqual(['etapa:-3', 'etapa:0', 'etapa:15', 'etapa:7']);
    await ejecutarRegla(regla, { ahora: dia(30) }, { db, ...sinLog });
    expect(db._mensajes.map((m) => m.etapa)).toEqual(['15', '30']);
  });

  it('cuentas saldadas o con saldo 0 no reciben recordatorio', async () => {
    const db = dbCon([
      cuota({ id: 1, estado: 'PAGADA' }),
      cuota({ id: 2, cobros: [{ monto: 1500, eliminado: false }] }),
      cuota({ id: 3, cobros: [{ monto: 500, eliminado: false }] }), // abonada: recuerda el saldo
    ]);
    await ejecutarRegla(regla, { ahora: dia(7) }, { db, ...sinLog });
    expect(db._mensajes).toHaveLength(1);
    expect(db._mensajes[0].texto).toContain('el pago de Q1,000.00');
  });

  it('con la regla apagada no prepara ni marca nada', async () => {
    const db = dbCon([cuota()]);
    db.automatizacion.findMany = async () => [{ reglaKey: 'recordatorio-cobro', empresaId: null, activa: false }];
    await ejecutarRegla(regla, { ahora: dia(0) }, { db, ...sinLog });
    expect(db._mensajes).toHaveLength(0);
    expect(marcas(db)).toEqual([]);
  });
});

describe('ciclo financiero', () => {
  const previo = process.env.FINANZAS_CICLO_ENABLED;
  afterEach(() => { process.env.FINANZAS_CICLO_ENABLED = previo; });

  it('orden F1: los fees antes que los recordatorios', () => {
    expect(ORDEN_CICLO.indexOf('fee-recurrente')).toBeLessThan(ORDEN_CICLO.indexOf('recordatorio-cobro'));
    expect(ORDEN_CICLO).toEqual(['fee-recurrente', 'proyecto-terminado-cxc', 'gastos-fijos', 'recordatorio-cobro',
      'cliente-moroso', 'auto-aprobar', 'pedir-factura', 'conciliacion', 'flujo-caja']);
  });

  it('automático: apagado sin FINANZAS_CICLO_ENABLED y antes de las 6:00 GT', async () => {
    delete process.env.FINANZAS_CICLO_ENABLED;
    expect(await ciclo.evaluar({ ahora: dia(0) })).toEqual([]);
    process.env.FINANZAS_CICLO_ENABLED = 'true';
    expect(await ciclo.evaluar({ ahora: aGT(new Date('2026-03-10T11:00:00Z')) })).toEqual([]); // 5:00 GT
    expect(await ciclo.evaluar({ ahora: dia(0) })).toEqual([{ entidadId: 'ciclo', periodo: '2026-03-10', entidadNombre: 'Ciclo diario' }]);
  });

  it('corre una vez al día y prepara los recordatorios', async () => {
    process.env.FINANZAS_CICLO_ENABLED = '1';
    const db = dbCon([cuota()]);
    const primera = await ejecutarRegla(ciclo, { ahora: dia(0) }, { db, ...sinLog, deps: sinLog });
    expect(primera.resultados[0]).toMatchObject({ ok: true, acciones: 1 });
    const segunda = await ejecutarRegla(ciclo, { ahora: dia(0) }, { db, ...sinLog, deps: sinLog });
    expect(segunda.saltadasIdempotencia).toBe(1);
    expect(db._mensajes.map((m) => m.etapa)).toEqual(['0']);
  });

  it('a mano corre aunque el flag esté apagado, sin repetir etapas', async () => {
    delete process.env.FINANZAS_CICLO_ENABLED;
    const db = dbCon([cuota()]);
    await ejecutarRegla(ciclo, { ahora: dia(7), manual: true }, { db, ...sinLog, deps: sinLog });
    const otra = await ejecutarRegla(ciclo, { ahora: dia(7), manual: true }, { db, ...sinLog, deps: sinLog });
    expect(otra.resultados[0].acciones).toBe(0);
    expect(db._mensajes.map((m) => m.etapa)).toEqual(['7']);
  });
});
