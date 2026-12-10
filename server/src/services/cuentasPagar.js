// Cuentas por pagar (TORO Backoffice, Fase 3A). Un gasto es un `Costo` con
// `estadoPago`: Por aprobar → Aprobada | Rechazada; Aprobada + factura → Pagada.
// Separar quién aprueba (capacidad `aprobar`) de quién paga (`pagar`) es el
// punto: nada sale de la cuenta de Toro sin visto bueno, salvo lo que la regla
// a6 aprueba sola (con factura y bajo el umbral). Pago siempre por el total.
import { aGTQ, retencionIsr } from './fiscal.js';
import { formatoMonto } from './cuentasCobrar.js';
import { DIA_MS } from '../automatizaciones/types.js';

export const REGLA_AUTO_APROBAR = 'auto-aprobar';
export const REGLA_PEDIR_FACTURA = 'pedir-factura';
export const APROBADOR_AUTOMATICO = 'Automático (bajo umbral)';
export const DIAS_PEDIR_FACTURA = 3;
export const ESTADOS_ABIERTOS = ['POR_APROBAR', 'APROBADA'];
const MONEDAS = ['GTQ', 'USD'];

const error = (status, mensaje) => Object.assign(new Error(mensaje), { status });
// Día de calendario: el de una fecha guardada es su fecha UTC; «hoy» es el día GT
const diaDe = (fecha) => Math.floor(new Date(fecha).getTime() / DIA_MS);
const soloDia = (fecha) => new Date(diaDe(fecha) * DIA_MS);

export const tieneFactura = (costo) => !!costo?.numeroFactura?.trim();
export const abierto = (costo) => ESTADOS_ABIERTOS.includes(costo?.estadoPago);

/** a6: Por aprobar, con factura y total (en GTQ) ≤ umbral. Umbral 0 = nunca. */
export function autoAprobable(costo, { umbral, tipoCambio }) {
  if (costo?.estadoPago !== 'POR_APROBAR' || !tieneFactura(costo)) return false;
  const total = aGTQ(Number(costo.monto), costo.moneda, tipoCambio);
  return total > 0 && total <= Number(umbral || 0);
}

/** a9: abierto, sin factura, sin pedirla aún y registrado hace ≥ 3 días. */
export function debePedirFactura(costo, ahora) {
  if (!abierto(costo) || tieneFactura(costo) || costo.facturaPedida) return false;
  return diaDe(ahora) - diaDe(costo.fecha) >= DIAS_PEDIR_FACTURA;
}

/** Texto exacto de a9 del Backoffice. */
export function textoPedirFactura(costo) {
  return `Hola, le saludamos de TORO Content Factory. Para programar el pago de «${costo.descripcion}» `
    + `por ${formatoMonto(costo.monto, costo.moneda)} necesitamos la factura. ¿Nos la puede enviar? Gracias.`;
}

/** Campos derivados para la pantalla (no se guardan). */
export function conDerivados(costo, ahora) {
  return {
    ...costo,
    retencionIsr: retencionIsr(costo.monto, costo.colaborador?.retieneIsr),
    vencido: abierto(costo) && !!costo.fechaVencimiento && diaDe(costo.fechaVencimiento) < diaDe(ahora),
  };
}

const texto = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
function fechaDia(v, etiqueta) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(`${v}T00:00:00Z`))) {
    throw error(400, `${etiqueta}: usa el formato AAAA-MM-DD`);
  }
  return new Date(`${v}T00:00:00Z`);
}

/**
 * Valida un gasto nuevo (registrar = nuevaCxp del Backoffice). Proveedor (un
 * Colaborador, proveedor o del equipo) obligatorio; proyecto opcional.
 */
export async function validarGasto(db, body) {
  const colaboradorId = Number(body.colaboradorId);
  if (!Number.isInteger(colaboradorId) || colaboradorId <= 0) throw error(400, 'Elige el proveedor');
  const proveedor = await db.colaborador.findFirst({ where: { id: colaboradorId, eliminado: false }, select: { id: true } });
  if (!proveedor) throw error(400, 'El proveedor no existe');
  let proyectoId = null;
  if (body.proyectoId !== undefined && body.proyectoId !== null && body.proyectoId !== '') {
    proyectoId = Number(body.proyectoId);
    const proyecto = Number.isInteger(proyectoId)
      && await db.proyecto.findFirst({ where: { id: proyectoId, eliminado: false }, select: { id: true } });
    if (!proyecto) throw error(400, 'El proyecto no existe');
  }
  const descripcion = texto(body.descripcion);
  if (!descripcion) throw error(400, 'Escribe el concepto del gasto');
  const monto = Math.round(Number(body.monto) * 100) / 100;
  if (!Number.isFinite(monto) || monto <= 0) throw error(400, 'El total debe ser mayor a 0');
  const moneda = body.moneda || 'GTQ';
  if (!MONEDAS.includes(moneda)) throw error(400, 'Moneda no válida');
  return {
    colaboradorId, proyectoId, descripcion, monto, moneda,
    numeroFactura: texto(body.numeroFactura, 60) || null,
    fechaVencimiento: fechaDia(body.fechaVencimiento, 'Vence'),
  };
}

/** Crea el gasto «Por aprobar» con fecha de hoy (día GT). */
export async function registrarGasto(db, datos, { empresaId, ahora }) {
  return db.costo.create({
    data: {
      ...datos, empresaId, estadoPago: 'POR_APROBAR', fecha: soloDia(ahora),
      tipo: datos.proyectoId ? 'DIRECTO' : 'FIJO', periodicidad: 'UNICA',
    },
  });
}

export async function buscarGasto(db, id) {
  const n = Number(id);
  const costo = Number.isInteger(n) && n > 0 ? await db.costo.findFirst({ where: { id: n, eliminado: false } }) : null;
  if (!costo) throw error(404, 'Gasto no encontrado');
  return costo;
}

// Transición condicionada al estado esperado: si otro usuario se adelantó,
// el updateMany no toca nada y se responde 409 con el motivo.
async function transicion(db, id, desde, data, mensaje) {
  const { count } = await db.costo.updateMany({ where: { id, eliminado: false, ...desde }, data });
  if (!count) throw error(409, mensaje);
  return db.costo.findFirst({ where: { id, eliminado: false } });
}

export const aprobar = (db, id, quien) => transicion(db, id, { estadoPago: 'POR_APROBAR' },
  { estadoPago: 'APROBADA', aprobadoPor: quien }, 'Este gasto ya no está por aprobar.');

export const rechazar = (db, id, quien) => transicion(db, id, { estadoPago: 'POR_APROBAR' },
  { estadoPago: 'RECHAZADA', aprobadoPor: quien }, 'Este gasto ya no está por aprobar.');

export async function pagar(db, id, ahora) {
  const costo = await buscarGasto(db, id);
  if (costo.estadoPago !== 'APROBADA') throw error(409, 'Solo se pagan gastos aprobados.');
  if (!tieneFactura(costo)) throw error(409, 'Sin factura no se paga: registra la factura primero.');
  return transicion(db, costo.id, { estadoPago: 'APROBADA', numeroFactura: { not: null } },
    { estadoPago: 'PAGADA', fechaPago: soloDia(ahora) }, 'Solo se pagan gastos aprobados.');
}

export async function anotarFactura(db, id, numero) {
  const numeroFactura = texto(numero, 60);
  if (!numeroFactura) throw error(400, 'Escribe el número de factura');
  const costo = await buscarGasto(db, id);
  if (!abierto(costo)) throw error(409, 'La factura se registra en gastos por aprobar o aprobados.');
  return transicion(db, costo.id, { estadoPago: { in: ESTADOS_ABIERTOS } }, { numeroFactura },
    'La factura se registra en gastos por aprobar o aprobados.');
}

/**
 * Cambiar el monto o la moneda de un gasto ya aprobado lo devuelve a «Por
 * aprobar»: la aprobación fue por otra cifra. Devuelve los campos extra a
 * escribir en el PUT (o {} si no aplica).
 */
export function reaprobarSiCambia(antes, monto, moneda) {
  if (antes?.estadoPago !== 'APROBADA') return {};
  const cambiaMonto = monto !== undefined && monto !== null && Number(monto) !== Number(antes.monto);
  const cambiaMoneda = moneda !== undefined && moneda !== antes.moneda;
  return cambiaMonto || cambiaMoneda ? { estadoPago: 'POR_APROBAR', aprobadoPor: null } : {};
}
