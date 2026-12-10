// Bandeja de pendientes (Fase 2C): prioridades F16, textos del Backoffice,
// facturas por emitir del mes y agenda F17. Datos inventados.
import { describe, it, expect } from 'vitest';
import { armarPendientes, armarAgenda, cuando, lista } from '../pendientes.js';
import { aGT } from '../../automatizaciones/types.js';

// Miércoles 10 dic 2026, 9:00 GT
const AHORA = aGT(new Date('2026-12-10T15:00:00Z'));
const cli = { id: 1, nombre: 'Café Inventado' };
// Vencimientos como se guardan: a mano a medianoche UTC, recurrentes a 06:00Z
const cuenta = (id, vence, extra = {}) => ({
  id, concepto: `Redes · cuota ${id}`, saldo: 1000, moneda: 'GTQ', fechaVencimiento: new Date(vence), cliente: cli, ...extra,
});

describe('textos auxiliares', () => {
  it('cuando() y lista() como el Backoffice', () => {
    expect([0, 1, -1, -5, 4].map(cuando)).toEqual(['hoy', 'mañana', 'ayer', 'hace 5 d', 'en 4 d']);
    expect(lista(['A', 'B'])).toBe('A, B');
    expect(lista(['A', 'B', 'C', 'D', 'E'])).toBe('A, B, C y 2 más');
  });
});

describe('prioridades F16', () => {
  const cuentas = [
    cuenta(1, '2026-12-14T00:00:00Z'), // en 4 d: fuera
    cuenta(2, '2026-12-13T06:00:00Z'), // en 3 d: media
    cuenta(3, '2026-12-12T00:00:00Z'), // en 2 d: media
    cuenta(4, '2026-12-11T00:00:00Z'), // mañana: alta
    cuenta(5, '2026-12-10T00:00:00Z'), // hoy: alta
    cuenta(6, '2026-12-09T06:00:00Z'), // ayer: vencida
    cuenta(7, '2026-11-01T00:00:00Z', { saldo: 250.5, moneda: 'USD' }), // vencida hace 39 d
  ];
  const items = armarPendientes({ cuentas, ahora: AHORA });

  it('vencidas primero (la más antigua arriba), luego por vencer en orden', () => {
    expect(items.map((i) => `${i.id}:${i.prioridad}`)).toEqual([
      'vencida:7:alta', 'vencida:6:alta', 'porVencer:5:alta', 'porVencer:4:alta', 'porVencer:3:media', 'porVencer:2:media',
    ]);
  });

  it('textos iguales a pendientes() del Backoffice', () => {
    expect(items[0]).toMatchObject({ titulo: 'Cobrar $250.50 a Café Inventado', detalle: 'Cuenta N.º 7 · venció hace 39 d · Redes · cuota 7' });
    expect(items[1].detalle).toBe('Cuenta N.º 6 · venció ayer · Redes · cuota 6');
    expect(items[2].titulo).toBe('Café Inventado paga Q1,000.00 hoy');
    expect(items[3].titulo).toBe('Café Inventado paga Q1,000.00 mañana');
    expect(items[5].titulo).toBe('Café Inventado paga Q1,000.00 en 3 d');
    expect(items[0].accion).toMatchObject({ tipo: 'cobro', capacidad: 'cobrar' });
  });
});

describe('facturas por emitir del mes', () => {
  const base = { monto: 1120, moneda: 'GTQ', concepto: 'Fee', cliente: cli, sinFactura: false, facturaEmitida: false, numeroFactura: null };
  const porEmitir = [
    { ...base, id: 1, fechaEmision: new Date('2026-12-01T06:00:00Z') }, // sí
    { ...base, id: 2, fechaEmision: new Date('2026-12-10T00:00:00Z') }, // hoy: sí
    { ...base, id: 3, fechaEmision: new Date('2026-12-11T06:00:00Z') }, // mañana: no
    { ...base, id: 4, fechaEmision: new Date('2026-11-30T06:00:00Z') }, // mes pasado: no
    { ...base, id: 5, fechaEmision: new Date('2026-12-02T06:00:00Z'), sinFactura: true },
    { ...base, id: 6, fechaEmision: new Date('2026-12-02T06:00:00Z'), facturaEmitida: true },
    { ...base, id: 7, fechaEmision: new Date('2026-12-02T06:00:00Z'), numeroFactura: 'FEL-A-1' }, // ya tenía número
  ];
  it('solo las del mes, emitidas hasta hoy, con factura y sin emitir', () => {
    const items = armarPendientes({ porEmitir, ahora: AHORA });
    expect(items.map((i) => i.id)).toEqual(['factura:1', 'factura:2']);
    expect(items[0]).toMatchObject({
      prioridad: 'media', titulo: 'Emitir factura de Café Inventado',
      detalle: 'Cuenta N.º 1 · Q1,120.00 · se emite en VentamaticFEL',
      accion: { tipo: 'facturaEmitida', capacidad: 'cobrar' },
    });
  });
});

describe('fuentes de la Bandeja (baja)', () => {
  it('mensajes, notas, por confirmar y configuración faltante, con su capacidad', () => {
    const items = armarPendientes({
      ahora: AHORA,
      mensajes: [{ id: 9, para: 'Café Inventado', canal: 'WHATSAPP_CORREO', etapa: '7', texto: 'Hola…' }],
      clientesConNota: [{ id: 3, nombre: 'Tienda', notaPendiente: ' Confirmar NIT ' }],
      clientesPorConfirmar: ['A', 'B', 'C', 'D'].map((nombre, id) => ({ id, nombre })),
      depositoCompleto: false,
      tipoCambioConfigurado: false,
    });
    expect(items.map((i) => [i.id, i.prioridad, i.accion.capacidad])).toEqual([
      ['mensaje:9', 'baja', 'cobrar'],
      ['nota:3', 'baja', 'config'],
      ['porConfirmar', 'baja', 'config'],
      ['deposito', 'baja', 'config'],
      ['tipoCambio', 'baja', 'config'],
    ]);
    expect(items[0].titulo).toBe('Para Café Inventado (WhatsApp + correo): Hola…');
    expect(items[1].titulo).toBe('Tienda: Confirmar NIT');
    expect(items[2].titulo).toBe('Define si llevan factura: A, B, C y 1 más');
  });

  it('nada pendiente con todo al día', () => {
    expect(armarPendientes({ ahora: AHORA })).toEqual([]);
  });
});

describe('agenda de 7 días (F17)', () => {
  it('vencimientos de hoy a 7 días y emisiones de mañana a 7 días, por fecha', () => {
    const agenda = armarAgenda({
      ahora: AHORA,
      cuentas: [cuenta(1, '2026-12-17T00:00:00Z'), cuenta(2, '2026-12-18T00:00:00Z'), cuenta(3, '2026-12-10T06:00:00Z'), cuenta(4, '2026-12-09T00:00:00Z')],
      emisiones: [
        { id: 8, fechaEmision: new Date('2026-12-12T06:00:00Z'), cliente: cli, concepto: 'Fee enero', monto: 500, moneda: 'GTQ' },
        { id: 9, fechaEmision: new Date('2026-12-10T06:00:00Z'), cliente: cli, concepto: 'Hoy', monto: 1, moneda: 'GTQ' },
      ],
    });
    expect(agenda.map((a) => a.id)).toEqual(['vence:3', 'emision:8', 'vence:1']);
    expect(agenda[0]).toMatchObject({ titulo: 'Vence Café Inventado', monto: 1000 });
    expect(agenda[1]).toMatchObject({ titulo: 'Café Inventado', detalle: 'Fee enero', monto: 500 });
  });
});
