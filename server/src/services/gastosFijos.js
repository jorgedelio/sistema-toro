// Gastos fijos presupuestados (TORO Backoffice, Fase 3B). Cada mes, la regla
// gastos-fijos (a10) genera la cuenta por pagar de cada fijo con monto: ya
// aprobada (es un gasto presupuestado), con factura «Recurrente», fecha el día
// 1 y vencimiento el día de pago (máx. 28). Los fijos en USD se convierten con
// el tipo de cambio del momento y guardan el monto original.
//
// Reportes (D11): un fijo activo ES el costo fijo mensual desde `desde`, igual
// que un Costo FIJO MENSUAL heredado; sus cuentas generadas son el pago de ese
// mismo costo y no se suman aparte. De un fijo inactivo cuentan solo las
// cuentas que llegó a generar.
import { aGTQ, r2 } from './fiscal.js';

export const REGLA_GASTOS_FIJOS = 'gastos-fijos';
export const APROBADOR_FIJO = 'Gasto fijo presupuestado';
export const FACTURA_RECURRENTE = 'Recurrente';
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MONEDAS = ['GTQ', 'USD'];
const error = (status, mensaje) => Object.assign(new Error(mensaje), { status });

/** «diciembre 2026» a partir de «2026-12». */
export function nombreMes(mes) {
  const [a, m] = mes.split('-').map(Number);
  return `${MESES[m - 1]} ${a}`;
}

/** Día de vencimiento al generar: el día de pago recortado a 28; sin día → 1 (F12). */
export const diaVencimiento = (fijo) => Math.min(Math.max(Number(fijo.diaPago) || 1, 1), 28);

export const montoGTQ = (fijo, tipoCambio) => r2(aGTQ(Number(fijo.monto), fijo.moneda, tipoCambio));
export const generaCuenta = (fijo) => !!fijo.activo && Number(fijo.monto) > 0;

/** Datos de la cuenta del mes (a10 exacta del Backoffice). */
export function cuentaDelMes(fijo, mes, { tipoCambio, empresaId }) {
  const usd = fijo.moneda === 'USD';
  const dd = String(diaVencimiento(fijo)).padStart(2, '0');
  return {
    empresaId,
    gastoFijoId: fijo.id,
    mes,
    colaboradorId: fijo.proveedorId || null,
    descripcion: `${fijo.nombre} — ${nombreMes(mes)}`,
    monto: montoGTQ(fijo, tipoCambio),
    moneda: 'GTQ',
    ...(usd ? { montoOriginal: Number(fijo.monto), monedaOriginal: 'USD', tipoCambioAplicado: Number(tipoCambio) } : {}),
    tipo: 'FIJO',
    periodicidad: 'UNICA',
    fecha: new Date(`${mes}-01T00:00:00Z`),
    fechaVencimiento: new Date(`${mes}-${dd}T00:00:00Z`),
    estadoPago: 'APROBADA',
    aprobadoPor: APROBADOR_FIJO,
    numeroFactura: FACTURA_RECURRENTE,
  };
}

/**
 * Reportes sin doble conteo: quita de `costos` las cuentas generadas por fijos
 * activos con monto y suma esos fijos como costo FIJO MENSUAL desde `desde`.
 */
export function costosConFijos(costos, fijos) {
  const vigentes = fijos.filter(generaCuenta);
  const ids = new Set(vigentes.map((f) => f.id));
  return [
    ...costos.filter((c) => !(c.gastoFijoId && ids.has(c.gastoFijoId))),
    ...vigentes.map((f) => ({
      id: `fijo:${f.id}`, gastoFijoId: f.id, descripcion: f.nombre, tipo: 'FIJO', periodicidad: 'MENSUAL',
      monto: f.monto, moneda: f.moneda, fecha: f.desde, proyectoId: null,
    })),
  ];
}

const texto = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** Valida alta (todo) o edición (solo lo que venga). Monto 0 = «falta monto». */
export async function validarFijo(db, body, { parcial = false } = {}) {
  const datos = {};
  if (!parcial || body.nombre !== undefined) {
    datos.nombre = texto(body.nombre, 120);
    if (!datos.nombre) throw error(400, 'Escribe el nombre del gasto fijo');
  }
  if (!parcial || body.monto !== undefined) {
    const monto = body.monto === '' || body.monto === null || body.monto === undefined ? 0 : Math.round(Number(body.monto) * 100) / 100;
    if (!Number.isFinite(monto) || monto < 0) throw error(400, 'El monto no puede ser negativo');
    datos.monto = monto;
  }
  if (!parcial || body.moneda !== undefined) {
    datos.moneda = body.moneda || 'GTQ';
    if (!MONEDAS.includes(datos.moneda)) throw error(400, 'Moneda no válida');
  }
  if (!parcial || body.diaPago !== undefined) {
    if (body.diaPago === null || body.diaPago === '' || body.diaPago === undefined) datos.diaPago = null;
    else {
      const dia = Number(body.diaPago);
      if (!Number.isInteger(dia) || dia < 1 || dia > 31) throw error(400, 'El día de pago va del 1 al 31');
      datos.diaPago = dia;
    }
  }
  if (body.proveedorId !== undefined) {
    if (body.proveedorId === null || body.proveedorId === '') datos.proveedorId = null;
    else {
      const id = Number(body.proveedorId);
      const prov = Number.isInteger(id) && await db.colaborador.findFirst({ where: { id, eliminado: false }, select: { id: true } });
      if (!prov) throw error(400, 'El proveedor no existe');
      datos.proveedorId = id;
    }
  }
  if (body.conFactura !== undefined) datos.conFactura = !!body.conFactura;
  if (body.activo !== undefined) datos.activo = !!body.activo;
  if (body.nota !== undefined) datos.nota = texto(body.nota, 300) || null;
  return datos;
}

/**
 * Sin proveedor elegido, el fijo crea el suyo con el mismo nombre (como el
 * Backoffice), o reutiliza el proveedor que ya se llame así.
 */
export async function proveedorParaFijo(db, { nombre, moneda }) {
  const existente = await db.colaborador.findFirst({
    where: { tipo: 'PROVEEDOR', eliminado: false, nombre: { equals: nombre, mode: 'insensitive' } }, select: { id: true },
  });
  if (existente) return existente.id;
  const nuevo = await db.colaborador.create({
    data: { nombre, tipo: 'PROVEEDOR', tipoProveedor: moneda === 'USD' ? 'Suscripción en dólares' : 'Servicio' },
  });
  return nuevo.id;
}

/**
 * D11: qué Costo FIJO heredados pasan a ser gastos fijos. Solo los MENSUAL
 * (un fijo es mensual); los ANUAL se listan y se quedan como están. El día de
 * pago queda sin fecha (día 1): el `fecha` heredado es el mes de alta, no un
 * día de pago. `desde` conserva ese mes para que los reportes no cambien.
 */
export function planConversion(costos) {
  const convertir = [];
  const omitidos = [];
  for (const c of costos) {
    if (c.tipo !== 'FIJO' || c.gastoFijoId || c.estadoPago === 'RECHAZADA') continue;
    if (c.periodicidad !== 'MENSUAL') { omitidos.push({ costo: c, motivo: c.periodicidad === 'ANUAL' ? 'anual' : 'pago único' }); continue; }
    convertir.push({
      costoId: c.id,
      fijo: {
        nombre: c.descripcion, monto: Number(c.monto), moneda: c.moneda, proveedorId: c.colaboradorId || null,
        diaPago: null, desde: c.fecha, nota: `Convertido del costo fijo N.º ${c.id}`,
      },
    });
  }
  return { convertir, omitidos };
}
