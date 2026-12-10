// Gastos fijos (Fase 3B): a10, reportes sin doble conteo y conversión D11.
// Datos inventados; db falsas.
import { describe, it, expect } from 'vitest';
import {
  cuentaDelMes, diaVencimiento, nombreMes, costosConFijos, validarFijo, planConversion, proveedorParaFijo,
} from '../gastosFijos.js';
import { armarPendientes } from '../pendientes.js';
import regla from '../../automatizaciones/reglas/gastos-fijos.js';
import generarFijo from '../../automatizaciones/acciones/generar-fijo.js';
import { aGT } from '../../automatizaciones/types.js';

const gt = (iso, hora = '15:00') => aGT(new Date(`${iso}T${hora}:00Z`));
const dia = (f) => new Date(f).toISOString().slice(0, 10);
const fijo = (extra = {}) => ({ id: 3, nombre: 'Renta oficina', monto: 4500, moneda: 'GTQ', diaPago: 5, proveedorId: 8, activo: true, desde: new Date('2026-01-01T00:00:00Z'), ...extra });

describe('a10 · cuenta del mes', () => {
  it('aprobada, factura «Recurrente», fecha día 1 y vence el día de pago', () => {
    const c = cuentaDelMes(fijo(), '2026-12', { tipoCambio: 7.75, empresaId: 1 });
    expect(c).toMatchObject({
      gastoFijoId: 3, mes: '2026-12', colaboradorId: 8, descripcion: 'Renta oficina — diciembre 2026', monto: 4500, moneda: 'GTQ',
      estadoPago: 'APROBADA', numeroFactura: 'Recurrente', tipo: 'FIJO', periodicidad: 'UNICA',
    });
    expect(dia(c.fecha)).toBe('2026-12-01');
    expect(dia(c.fechaVencimiento)).toBe('2026-12-05');
    expect(c.montoOriginal).toBeUndefined();
  });
  it('día 31 se recorta a 28 y sin día vence el 1 (F12)', () => {
    expect(diaVencimiento(fijo({ diaPago: 31 }))).toBe(28);
    expect(diaVencimiento(fijo({ diaPago: null }))).toBe(1);
    expect(dia(cuentaDelMes(fijo({ diaPago: 30 }), '2027-02', { tipoCambio: 7.75 }).fechaVencimiento)).toBe('2027-02-28');
  });
  it('en dólares se convierte y guarda el original', () => {
    const c = cuentaDelMes(fijo({ monto: 49.99, moneda: 'USD' }), '2026-12', { tipoCambio: 7.75 });
    expect(c).toMatchObject({ monto: 387.42, moneda: 'GTQ', montoOriginal: 49.99, monedaOriginal: 'USD', tipoCambioAplicado: 7.75 });
  });
  it('nombre del mes como el Backoffice', () => expect(nombreMes('2027-01')).toBe('enero 2027'));

  it('la regla genera el mes GT solo de los fijos que aún no lo tienen', async () => {
    let filtroFijos;
    const db = {
      gastoFijo: { findMany: async ({ where }) => { filtroFijos = where; return [fijo(), fijo({ id: 4, nombre: 'Software' })]; } },
      costo: { findMany: async ({ where }) => (where.mes === '2027-01' ? [{ gastoFijoId: 3 }] : []) },
    };
    // 31 dic 2026 a las 23:30 GT ya cuenta como diciembre; 1 ene 00:30 GT como enero
    const dic = await regla.evaluar({ db, ahora: gt('2027-01-01', '05:30'), deps: { tipoCambio: 7.75, empresaId: 1 } });
    expect(dic.map((t) => [t.entidadId, t.periodo])).toEqual([['3', '2026-12'], ['4', '2026-12']]);
    const ene = await regla.evaluar({ db, ahora: gt('2027-01-01', '06:30'), deps: { tipoCambio: 7.75, empresaId: 1 } });
    expect(ene.map((t) => t.entidadId)).toEqual(['4']);
    expect(filtroFijos).toMatchObject({ eliminado: false, activo: true, monto: { gt: 0 } });
  });
  it('la acción no duplica: el @@unique (también con la del mes en la papelera) queda hecho en silencio', async () => {
    const duplicado = Object.assign(new Error('unique'), { code: 'P2002' });
    const db = { costo: { create: async () => { throw duplicado; } } };
    expect(await generarFijo({ db, payload: { cuenta: { gastoFijoId: 3, mes: '2026-12' } } })).toEqual({ ok: true, silencioso: true });
    const ok = { costo: { create: async ({ data }) => ({ id: 77, ...data }) } };
    expect(await generarFijo({ db: ok, payload: { cuenta: { gastoFijoId: 3, mes: '2026-12' } } })).toEqual({ ok: true, costoId: 77 });
    const roto = { costo: { create: async () => { throw new Error('caída'); } } };
    await expect(generarFijo({ db: roto, payload: { cuenta: { gastoFijoId: 3, mes: '2026-12' } } })).rejects.toThrow('caída');
  });
});

describe('reportes sin doble conteo (D11)', () => {
  const generada = { id: 50, gastoFijoId: 3, tipo: 'FIJO', periodicidad: 'UNICA', monto: 4500, moneda: 'GTQ', fecha: new Date('2026-12-01T00:00:00Z') };
  const otra = { id: 51, gastoFijoId: null, tipo: 'DIRECTO', periodicidad: 'UNICA', monto: 300, moneda: 'GTQ', fecha: new Date('2026-12-03T00:00:00Z') };
  it('un fijo activo cuenta como mensual y sus cuentas generadas no se suman aparte', () => {
    const r = costosConFijos([generada, otra], [fijo()]);
    expect(r.map((c) => c.id)).toEqual([51, 'fijo:3']);
    expect(r[1]).toMatchObject({ tipo: 'FIJO', periodicidad: 'MENSUAL', monto: 4500 });
  });
  it('de un fijo inactivo o sin monto cuentan solo sus cuentas reales', () => {
    expect(costosConFijos([generada, otra], [fijo({ activo: false })]).map((c) => c.id)).toEqual([50, 51]);
    expect(costosConFijos([otra], [fijo({ monto: 0 })]).map((c) => c.id)).toEqual([51]);
  });
  it('conversión: solo los FIJO MENSUAL vivos; los anuales y únicos se quedan', () => {
    const { convertir, omitidos } = planConversion([
      { id: 1, tipo: 'FIJO', periodicidad: 'MENSUAL', descripcion: 'Internet', monto: 400, moneda: 'GTQ', colaboradorId: 2, fecha: new Date('2025-03-01T00:00:00Z'), estadoPago: 'PAGADA' },
      { id: 2, tipo: 'FIJO', periodicidad: 'ANUAL', descripcion: 'Dominio', monto: 120, moneda: 'USD', fecha: new Date(), estadoPago: 'PAGADA' },
      { id: 3, tipo: 'FIJO', periodicidad: 'UNICA', descripcion: 'Silla', monto: 900, moneda: 'GTQ', fecha: new Date(), estadoPago: 'PAGADA' },
      { id: 4, tipo: 'DIRECTO', periodicidad: 'MENSUAL', descripcion: 'Editor', monto: 900, moneda: 'GTQ', fecha: new Date(), estadoPago: 'PAGADA' },
      { id: 5, tipo: 'FIJO', periodicidad: 'UNICA', gastoFijoId: 3, descripcion: 'Renta — dic', monto: 1, moneda: 'GTQ', fecha: new Date(), estadoPago: 'APROBADA' },
    ]);
    expect(convertir).toEqual([{ costoId: 1, fijo: expect.objectContaining({ nombre: 'Internet', monto: 400, proveedorId: 2, diaPago: null, desde: new Date('2025-03-01T00:00:00Z') }) }]);
    expect(omitidos.map((o) => [o.costo.id, o.motivo])).toEqual([[2, 'anual'], [3, 'pago único']]);
  });
});

describe('alta y edición', () => {
  const db = { colaborador: { findFirst: async ({ where }) => (where.id === 8 ? { id: 8 } : null) } };
  it('valida nombre, monto (0 = falta monto), moneda, día y proveedor', async () => {
    await expect(validarFijo(db, { nombre: ' ' })).rejects.toMatchObject({ status: 400 });
    await expect(validarFijo(db, { nombre: 'Luz', monto: -1 })).rejects.toMatchObject({ status: 400 });
    await expect(validarFijo(db, { nombre: 'Luz', diaPago: 32 })).rejects.toMatchObject({ status: 400 });
    await expect(validarFijo(db, { nombre: 'Luz', moneda: 'EUR' })).rejects.toMatchObject({ status: 400 });
    await expect(validarFijo(db, { nombre: 'Luz', proveedorId: 99 })).rejects.toMatchObject({ status: 400, message: 'El proveedor no existe' });
    await expect(validarFijo(db, { nombre: ' Luz ', monto: '' })).resolves.toEqual({ nombre: 'Luz', monto: 0, moneda: 'GTQ', diaPago: null });
  });
  it('la edición solo toca lo que viene', async () => {
    await expect(validarFijo(db, { monto: '250.555', activo: false }, { parcial: true })).resolves.toEqual({ monto: 250.56, activo: false });
  });
  it('sin proveedor reutiliza el del mismo nombre o crea uno', async () => {
    const creados = [];
    const conUno = { colaborador: { findFirst: async () => ({ id: 12 }), create: async () => { throw new Error('no debía crear'); } } };
    expect(await proveedorParaFijo(conUno, { nombre: 'Renta', moneda: 'GTQ' })).toBe(12);
    const vacio = { colaborador: { findFirst: async () => null, create: async ({ data }) => (creados.push(data), { id: 13 }) } };
    expect(await proveedorParaFijo(vacio, { nombre: 'Figma', moneda: 'USD' })).toBe(13);
    expect(creados[0]).toEqual({ nombre: 'Figma', tipo: 'PROVEEDOR', tipoProveedor: 'Suscripción en dólares' });
  });
});

describe('Bandeja', () => {
  it('avisa de los fijos sin monto (Gerencia) sin contarlos como gastos por aprobar', () => {
    const items = armarPendientes({ fijosSinMonto: [{ id: 1, nombre: 'Luz' }, { id: 2, nombre: 'Agua' }], ahora: gt('2026-12-10') });
    const item = items.find((i) => i.id === 'fijosSinMonto');
    expect(item).toMatchObject({ prioridad: 'baja', titulo: 'Faltan montos de gastos fijos: Luz, Agua', accion: { capacidad: 'config', a: '/gastos-fijos' } });
    expect(items.filter((i) => i.id.startsWith('gasto:'))).toHaveLength(0);
  });
});
