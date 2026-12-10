// Cuentas por cobrar (TORO Backoffice, Fase 2A): cobros parciales sobre CuotaPago.
//
// cobrado y saldo NO se guardan: se derivan de los CobroCuota activos. Al saldar
// se sigue escribiendo estado = PAGADA y fechaPago, para que reportes, reglas y
// MCP (que leen PAGADA + monto) den los mismos números que antes.
// Todas las funciones reciben `db` (prisma o fakeDb) para testear sin base real.

import { r2, saldoCuenta, agregarIva, quitarIva } from './fiscal.js';

export const FORMAS_COBRO = ['Transferencia', 'Cheque', 'Depósito', 'Efectivo'];
// Forma de los cobros creados por la migración y por «marcar pagada» sin detalle.
export const FORMA_NO_REGISTRADA = 'No registrada';

const error = (status, mensaje) => Object.assign(new Error(mensaje), { status });
const simbolo = (moneda) => (moneda === 'USD' ? '$' : 'Q');
export const formatoMonto = (n, moneda = 'GTQ') =>
  `${simbolo(moneda)}${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Σ de los cobros activos (los anulados llevan eliminado = true). */
export function cobradoDe(cobros = []) {
  return r2(cobros.filter((c) => !c.eliminado).reduce((t, c) => t + Number(c.monto), 0));
}

/** Agrega cobrado / saldo / abonada a una cuota que trae sus `cobros`. */
export function conSaldo(cuota) {
  const cobrado = cobradoDe(cuota.cobros);
  const saldo = saldoCuenta(cuota.monto, cobrado);
  return { ...cuota, cobrado, saldo, abonada: cobrado > 0 && saldo > 0 };
}

export const INCLUDE_COBROS = { cobros: { where: { eliminado: false }, orderBy: { fecha: 'asc' } } };

// Bloquea la fila de la cuota hasta el fin de la transacción: dos cobros
// simultáneos no pueden pasar ambos la validación «monto ≤ saldo».
async function bloquear(tx, id) {
  // Un id que no es número (p. ej. /cuotas/abc/cobros) es «no encontrada», no un 500 de Prisma.
  if (!Number.isInteger(id) || id <= 0) throw error(404, 'Cuenta por cobrar no encontrada');
  if (tx.$queryRaw) await tx.$queryRaw`SELECT id FROM "CuotaPago" WHERE id = ${id} FOR UPDATE`;
  const cuota = await tx.cuotaPago.findFirst({ where: { id, eliminado: false }, include: INCLUDE_COBROS });
  if (!cuota) throw error(404, 'Cuenta por cobrar no encontrada');
  return conSaldo(cuota);
}

const enTransaccion = (db, fn) => (db.$transaction ? db.$transaction(fn) : fn(db));

/**
 * Registra un cobro (total o parcial). Si deja el saldo en 0 marca la cuota
 * PAGADA con la fecha del cobro.
 * @returns {Promise<{ cuota: object, cobro: object, saldada: boolean }>}
 */
export async function registrarCobro(db, { cuotaId, monto, fecha, forma, referencia, usuario }) {
  return enTransaccion(db, async (tx) => {
    const cuota = await bloquear(tx, cuotaId);
    if (cuota.saldo <= 0) throw error(400, 'Esta cuenta ya está cobrada.');
    const m = r2(Number(monto));
    if (!Number.isFinite(m)) throw error(400, 'Monto inválido.');
    // Mismo mensaje que el Backoffice: num(a, 'monto', 0.01, saldo)
    if (m < 0.01 || m > cuota.saldo) {
      throw error(400, `El monto debe estar entre ${formatoMonto(0.01, cuota.moneda)} y ${formatoMonto(cuota.saldo, cuota.moneda)}.`);
    }
    const formaFinal = forma || FORMA_NO_REGISTRADA;
    if (formaFinal !== FORMA_NO_REGISTRADA && !FORMAS_COBRO.includes(formaFinal)) {
      throw error(400, `Forma de cobro inválida: ${formaFinal}`);
    }
    const fechaCobro = fecha ? new Date(fecha) : new Date();
    if (Number.isNaN(fechaCobro.getTime())) throw error(400, 'Fecha de cobro inválida.');
    const cobro = await tx.cobroCuota.create({
      data: {
        cuotaId, monto: m, fecha: fechaCobro, forma: formaFinal,
        referencia: referencia ? String(referencia).slice(0, 120) : null,
        registradoPor: usuario?.nombre || usuario?.email || 'Sistema',
      },
    });
    const saldada = r2(cuota.saldo - m) <= 0;
    let final = cuota;
    if (saldada) {
      final = await tx.cuotaPago.update({ where: { id: cuotaId }, data: { estado: 'PAGADA', fechaPago: fechaCobro }, include: INCLUDE_COBROS });
    } else {
      final = await tx.cuotaPago.findFirst({ where: { id: cuotaId }, include: INCLUDE_COBROS });
    }
    return { cuota: conSaldo(final), cobro, saldada };
  });
}

/**
 * Anula un cobro (soft delete). Si la cuota estaba PAGADA y vuelve a tener
 * saldo, regresa a PENDIENTE (VENCIDA se deriva al leer).
 */
export async function anularCobro(db, { cobroId, usuario }) {
  return enTransaccion(db, async (tx) => {
    const cobro = await tx.cobroCuota.findFirst({ where: { id: cobroId, eliminado: false } });
    if (!cobro) throw error(404, 'Cobro no encontrado');
    await bloquear(tx, cobro.cuotaId);
    await tx.cobroCuota.update({
      where: { id: cobroId },
      data: { eliminado: true, fechaEliminacion: new Date(), eliminadoPor: usuario?.nombre || usuario?.email || null },
    });
    let cuota = conSaldo(await tx.cuotaPago.findFirst({ where: { id: cobro.cuotaId }, include: INCLUDE_COBROS }));
    const reabierta = cuota.estado === 'PAGADA' && cuota.saldo > 0;
    if (reabierta) {
      cuota = conSaldo(await tx.cuotaPago.update({ where: { id: cuota.id }, data: { estado: 'PENDIENTE', fechaPago: null }, include: INCLUDE_COBROS }));
    }
    return { cuota, cobro, reabierta };
  });
}

/**
 * «Marcar pagada» de siempre = cobrar el saldo completo. Si ya no hay saldo
 * solo asegura el estado PAGADA (cuotas con cobros que ya sumaban el total).
 */
export async function cobrarSaldo(db, { cuotaId, fecha, forma, referencia, usuario }) {
  const cuota = await bloquear(db, cuotaId);
  if (cuota.saldo > 0) {
    return registrarCobro(db, { cuotaId, monto: cuota.saldo, fecha, forma, referencia, usuario });
  }
  const final = await db.cuotaPago.update({
    where: { id: cuotaId },
    data: { estado: 'PAGADA', fechaPago: cuota.fechaPago || (fecha ? new Date(fecha) : new Date()) },
    include: INCLUDE_COBROS,
  });
  return { cuota: conSaldo(final), cobro: null, saldada: cuota.estado !== 'PAGADA' };
}

/**
 * «Deshacer pago»: anula todos los cobros activos y deja la cuota en `estado`
 * (PENDIENTE por defecto). Los cobros quedan en la base como anulados.
 */
export async function deshacerCobros(db, { cuotaId, estado = 'PENDIENTE', usuario }) {
  return enTransaccion(db, async (tx) => {
    const cuota = await bloquear(tx, cuotaId);
    const quien = usuario?.nombre || usuario?.email || null;
    for (const c of cuota.cobros) {
      await tx.cobroCuota.update({ where: { id: c.id }, data: { eliminado: true, fechaEliminacion: new Date(), eliminadoPor: quien } });
    }
    const final = await tx.cuotaPago.update({ where: { id: cuotaId }, data: { estado, fechaPago: null }, include: INCLUDE_COBROS });
    return { cuota: conSaldo(final), anulados: cuota.cobros.length };
  });
}

/** «+ IVA 12 %» / quitar IVA, con los rechazos del Backoffice (F8). */
export async function alternarIva(db, { cuotaId }) {
  return enTransaccion(db, async (tx) => {
    const cuota = await bloquear(tx, cuotaId);
    if (cuota.sinFactura) throw error(400, 'Esta cuenta es sin factura: no lleva IVA.');
    let data, mensaje;
    if (!cuota.masIva) {
      const { base, total } = agregarIva({ total: Number(cuota.monto), cobrado: cuota.cobrado });
      data = { masIva: true, base, monto: total };
      mensaje = `IVA 12% agregado: ${formatoMonto(base, cuota.moneda)} + ${formatoMonto(r2(total - base), cuota.moneda)} = ${formatoMonto(total, cuota.moneda)}`;
    } else {
      const { total } = quitarIva({ total: Number(cuota.monto), base: cuota.base, cobrado: cuota.cobrado });
      data = { masIva: false, base: null, monto: total };
      mensaje = `IVA quitado: total vuelve a ${formatoMonto(total, cuota.moneda)}`;
    }
    // Si al quitar el IVA lo cobrado iguala el nuevo total, la cuenta queda saldada.
    if (r2(Number(data.monto) - cuota.cobrado) <= 0 && cuota.cobrado > 0) {
      data.estado = 'PAGADA';
      data.fechaPago = cuota.fechaPago || cuota.cobros.at(-1)?.fecha || new Date();
    }
    const final = await tx.cuotaPago.update({ where: { id: cuotaId }, data, include: INCLUDE_COBROS });
    return { cuota: conSaldo(final), mensaje };
  });
}

/** Factura emitida (FEL) sí/no. Rechazada en cuentas sin factura (F9). */
export async function alternarFacturaEmitida(db, { cuotaId, numeroFactura }) {
  const cuota = await bloquear(db, cuotaId);
  if (cuota.sinFactura) throw error(400, 'Esta cuenta es sin factura.');
  const emitida = !cuota.facturaEmitida;
  const data = { facturaEmitida: emitida, fechaFacturaEmitida: emitida ? new Date() : null };
  if (emitida && numeroFactura !== undefined) data.numeroFactura = String(numeroFactura).trim().slice(0, 60) || null;
  const final = await db.cuotaPago.update({ where: { id: cuotaId }, data, include: INCLUDE_COBROS });
  return { cuota: conSaldo(final), mensaje: emitida ? 'Factura marcada como emitida' : 'Factura desmarcada' };
}

/**
 * Valida un cambio de monto / base en la edición de una cuenta:
 * - con IVA agregado se edita la base y el total = base × 1.12;
 * - el total nunca puede quedar por debajo de lo cobrado (Backoffice).
 * Devuelve los campos a escribir ({} si no cambian).
 */
export function cambioDeMonto(cuota, { monto, base }) {
  const cobrado = cobradoDe(cuota.cobros);
  let nuevo = {};
  if (cuota.masIva) {
    if (base !== undefined && base !== null && base !== '') {
      const b = r2(Number(base));
      if (!(b >= 0.01)) throw error(400, 'Monto inválido.');
      nuevo = { base: b, monto: r2(b * 1.12) };
    } else if (monto !== undefined && monto !== null && monto !== '' && r2(Number(monto)) !== r2(Number(cuota.monto))) {
      throw error(400, 'Esta cuenta lleva IVA agregado: edita el monto sin IVA.');
    }
  } else if (monto !== undefined && monto !== null && monto !== '') {
    const m = r2(Number(monto));
    if (!Number.isFinite(m) || m < 0) throw error(400, 'Monto inválido.');
    nuevo = { monto: m };
  }
  if (nuevo.monto !== undefined && nuevo.monto < cobrado) {
    throw error(400, `Esta cuenta ya tiene ${formatoMonto(cobrado, cuota.moneda)} cobrado: el total no puede ser menor.`);
  }
  return nuevo;
}

/**
 * Tras cambiar el monto: si lo cobrado ya cubre el total, la cuenta queda
 * PAGADA; si una PAGADA vuelve a tener saldo, regresa a PENDIENTE.
 * Devuelve el parche de estado ({} si no cambia).
 */
export function estadoTrasMonto(cuota) {
  const { cobrado, saldo } = conSaldo(cuota);
  if (saldo <= 0 && cobrado > 0 && cuota.estado !== 'PAGADA') {
    return { estado: 'PAGADA', fechaPago: cuota.cobros.at(-1)?.fecha || new Date() };
  }
  if (saldo > 0 && cuota.estado === 'PAGADA') return { estado: 'PENDIENTE', fechaPago: null };
  return {};
}
