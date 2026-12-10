// Tesorería (TORO Backoffice, Fase 4): cuentas bancarias, movimientos, su
// conciliación (regla a7) y las alertas que se quedan hasta resolverse.
//
// Un movimiento ajusta el saldo de SU cuenta (F20: multi-cuenta). La
// conciliación replica a7 con dos correcciones (D6):
//  - b/F14: un ingreso con varias cuentas por cobrar del mismo monto ya no se
//    sugiere con la primera: queda «sugerido» y se listan todas para elegir.
//  - c/F10: un egreso contra un gasto aprobado SIN factura concilia el
//    movimiento, pero el gasto no se da por pagado: queda una alerta hasta que
//    se registra su factura (y entonces se paga solo).
// Las decisiones son funciones puras (decidirIngreso / decidirEgreso); las
// escrituras van en transacción y con la condición de estado en el WHERE, para
// que dos conciliaciones del mismo movimiento no pasen ambas.
import { r2, aGTQ } from './fiscal.js';
import { formatoMonto, registrarCobro } from './cuentasCobrar.js';
import { cuentasAbiertas } from './mensajes.js';
import { tieneFactura, aprobar, pagar, buscarGasto } from './cuentasPagar.js';
import { DIA_MS } from '../automatizaciones/types.js';
import { sumarMeses, diasCreditoEfectivos } from './fiscal.js';
import { cargarFees, proximoCobroDe, diaAncla } from './fees.js';
import { diaVencimiento, montoGTQ } from './gastosFijos.js';
import { obtenerConfig, obtenerFinanzas } from './config.js';
import { cicloFinancieroHabilitado } from '../automatizaciones/flags.js';

export const REGLA_CONCILIACION = 'conciliacion';
export const REGLA_FLUJO = 'flujo-caja';
export const CONCILIADOR = 'Conciliación bancaria';
export const TIPOS_CUENTA = ['Monetaria', 'Ahorro'];

// Alertas persistentes: tipo → capacidad que la ve y la resuelve
export const ALERTAS = {
  pago_sin_aprobacion: 'aprobar',
  pago_sin_factura: 'pagar',
  flujo_bajo_minimo: 'aprobar',
};

const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const error = (status, mensaje) => Object.assign(new Error(mensaje), { status });
const diaDe = (fecha) => Math.floor(new Date(fecha).getTime() / DIA_MS);
const enTransaccion = (db, fn) => (db.$transaction ? db.$transaction(fn) : fn(db));
/** «15 dic» (fmt() del Backoffice) de un día entero. */
export const diaCorto = (dia) => { const d = new Date(dia * DIA_MS); return `${d.getUTCDate()} ${MESES_CORTOS[d.getUTCMonth()]}`; };

/** norm() del Backoffice: sin acentos, minúsculas, espacios simples. */
export const normalizar = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * a7, ingreso. `cuentas` = cuentas por cobrar con saldo (conSaldo) y su
 * cliente, en orden de vencimiento. Mismo monto y moneda; si el nombre del
 * cliente está en la descripción, se cobra (la más antigua de ese cliente).
 */
export function decidirIngreso(mov, cuentas) {
  const monto = r2(Number(mov.monto));
  const candidatas = cuentas.filter((c) => c.saldo > 0 && r2(c.saldo) === monto && c.moneda === mov.moneda);
  const desc = normalizar(mov.descripcion);
  const delCliente = candidatas.find((c) => c.cliente?.nombre && desc.includes(normalizar(c.cliente.nombre)));
  if (delCliente) return { tipo: 'cobrar', cuota: delCliente };
  if (candidatas.length) return { tipo: 'sugerir', candidatas }; // D6b: todas, para elegir
  return { tipo: 'sin' };
}

/**
 * a7, egreso. `gastos` = cuentas por pagar abiertas (por aprobar o aprobadas)
 * sin un movimiento ya conciliado, en orden de vencimiento.
 */
export function decidirEgreso(mov, gastos) {
  const monto = r2(-Number(mov.monto));
  const igual = (g) => r2(Number(g.monto)) === monto && g.moneda === mov.moneda;
  const aprobado = gastos.find((g) => g.estadoPago === 'APROBADA' && igual(g));
  if (aprobado) return { tipo: tieneFactura(aprobado) ? 'pagar' : 'sinFactura', gasto: aprobado };
  const porAprobar = gastos.find((g) => g.estadoPago === 'POR_APROBAR' && igual(g));
  if (porAprobar) return { tipo: 'alerta', gasto: porAprobar };
  return { tipo: 'sin' };
}

const proveedorDe = (g) => g.colaborador?.nombre || 'un proveedor';
export const textoPagoSinAprobacion = (g) =>
  `Salieron ${formatoMonto(g.monto, g.moneda)} del banco hacia ${proveedorDe(g)} (gasto N.º ${g.id}: ${g.descripcion}) sin tu aprobación`;
export const textoPagoSinFactura = (g) =>
  `Salieron ${formatoMonto(g.monto, g.moneda)} del banco hacia ${proveedorDe(g)} (gasto N.º ${g.id}: ${g.descripcion}) y falta su factura: regístrala para darlo por pagado`;

// ── Lecturas para la conciliación ──
export const cuentasConSaldo = (db) => cuentasAbiertas(db, { selectCliente: { id: true, nombre: true } });

/** Gastos abiertos que aún no tienen un movimiento bancario conciliado. */
export async function gastosSinMovimiento(db) {
  return db.costo.findMany({
    where: {
      eliminado: false, estadoPago: { in: ['POR_APROBAR', 'APROBADA'] },
      movimientos: { none: { eliminado: false, estado: { in: ['CONCILIADO', 'ALERTA'] } } },
    },
    include: { colaborador: { select: { nombre: true } } },
    orderBy: [{ fechaVencimiento: 'asc' }, { fecha: 'asc' }, { id: 'asc' }],
  });
}

// Pasa el movimiento de un estado a otro solo si sigue en `desde`.
async function moverMovimiento(tx, id, desde, data) {
  const { count } = await tx.movimientoBancario.updateMany({ where: { id, eliminado: false, estado: { in: desde } }, data });
  if (count !== 1) throw error(409, 'Este movimiento ya cambió; recarga la página.');
}

async function crearAlerta(tx, { tipo, clave, mensaje, movimientoId = null, nivel = 'critica' }) {
  return tx.alerta.upsert({
    where: { clave },
    update: {},
    create: { clave, tipo, nivel, mensaje, movimientoId, persistente: true },
  });
}

/**
 * a7 para un movimiento NUEVO. Devuelve { resultado, detalle } o null si el
 * movimiento ya no está nuevo (otra corrida lo tomó).
 */
export async function conciliarMovimiento(db, movimientoId, { ahora }) {
  return enTransaccion(db, async (tx) => {
    const mov = await tx.movimientoBancario.findFirst({
      where: { id: movimientoId, eliminado: false, estado: 'NUEVO' },
      include: { cuenta: { select: { moneda: true } } },
    });
    if (!mov) return null;
    const m = { ...mov, moneda: mov.cuenta.moneda };
    if (Number(m.monto) > 0) {
      const d = decidirIngreso(m, await cuentasConSaldo(tx));
      if (d.tipo === 'cobrar') {
        await registrarCobro(tx, {
          cuotaId: d.cuota.id, monto: Number(m.monto), fecha: m.fecha,
          referencia: `Banco: movimiento N.º ${m.id}`, usuario: { nombre: CONCILIADOR },
        });
        await moverMovimiento(tx, m.id, ['NUEVO'], { estado: 'CONCILIADO', cuotaId: d.cuota.id });
        return { resultado: 'cobrado', detalle: `Movimiento N.º ${m.id} conciliado con la cuenta N.º ${d.cuota.id} (${d.cuota.cliente.nombre})` };
      }
      if (d.tipo === 'sugerir') {
        const unica = d.candidatas.length === 1 ? d.candidatas[0].id : null;
        await moverMovimiento(tx, m.id, ['NUEVO'], { estado: 'SUGERIDO', cuotaId: unica });
        return { resultado: 'sugerido', detalle: `Movimiento N.º ${m.id}: ${d.candidatas.length === 1 ? `probablemente es la cuenta N.º ${unica}` : `${d.candidatas.length} cuentas posibles`}; espera confirmación` };
      }
    } else {
      const d = decidirEgreso(m, await gastosSinMovimiento(tx));
      if (d.tipo === 'pagar') {
        await pagar(tx, d.gasto.id, ahora);
        await moverMovimiento(tx, m.id, ['NUEVO'], { estado: 'CONCILIADO', costoId: d.gasto.id });
        return { resultado: 'pagado', detalle: `Movimiento N.º ${m.id} conciliado con el pago del gasto N.º ${d.gasto.id} (${proveedorDe(d.gasto)})` };
      }
      if (d.tipo === 'sinFactura') {
        await moverMovimiento(tx, m.id, ['NUEVO'], { estado: 'CONCILIADO', costoId: d.gasto.id });
        await crearAlerta(tx, { tipo: 'pago_sin_factura', clave: `pago_sin_factura:${m.id}`, mensaje: textoPagoSinFactura(d.gasto), movimientoId: m.id, nivel: 'aviso' });
        return { resultado: 'sinFactura', detalle: `Movimiento N.º ${m.id} conciliado con el gasto N.º ${d.gasto.id}, que aún no tiene factura` };
      }
      if (d.tipo === 'alerta') {
        await moverMovimiento(tx, m.id, ['NUEVO'], { estado: 'ALERTA', costoId: d.gasto.id });
        await crearAlerta(tx, { tipo: 'pago_sin_aprobacion', clave: `pago_sin_aprobacion:${m.id}`, mensaje: textoPagoSinAprobacion(d.gasto), movimientoId: m.id });
        return { resultado: 'alerta', detalle: `ALERTA: movimiento N.º ${m.id}, pago sin aprobación (gasto N.º ${d.gasto.id})` };
      }
    }
    await moverMovimiento(tx, m.id, ['NUEVO'], { estado: 'SIN_COINCIDENCIA' });
    return { resultado: 'sin', detalle: `Movimiento N.º ${m.id} ${formatoMonto(m.monto, m.moneda)} sin coincidencia; requiere clasificación` };
  });
}

// ── Movimientos: alta, anulación y acciones manuales ──
export function validarMovimiento(body) {
  const cuentaId = Number(body.cuentaId);
  if (!Number.isInteger(cuentaId) || cuentaId <= 0) throw error(400, 'Elige la cuenta bancaria');
  const descripcion = String(body.descripcion || '').trim().slice(0, 200);
  if (!descripcion) throw error(400, 'Escribe la descripción del movimiento (como sale en el banco)');
  const monto = r2(Number(body.monto));
  if (!Number.isFinite(monto) || Math.abs(monto) > 1e9) throw error(400, 'Monto inválido');
  if (monto === 0) throw error(400, 'El monto no puede ser cero.');
  const fecha = body.fecha ? new Date(body.fecha) : null;
  if (!fecha || Number.isNaN(fecha.getTime())) throw error(400, 'Fecha inválida');
  return { cuentaId, descripcion, monto, fecha };
}

/** Registra el movimiento y ajusta el saldo de su cuenta, en una transacción. */
export async function registrarMovimiento(db, datos, { usuario }) {
  return enTransaccion(db, async (tx) => {
    const cuenta = await tx.cuentaBancaria.findFirst({ where: { id: datos.cuentaId, eliminado: false } });
    if (!cuenta) throw error(400, 'La cuenta bancaria no existe');
    const mov = await tx.movimientoBancario.create({ data: { ...datos, registradoPor: usuario } });
    await tx.cuentaBancaria.update({ where: { id: cuenta.id }, data: { saldo: { increment: datos.monto } } });
    return mov;
  });
}

/** Solo se anula lo que no movió dinero en otro lado (sin conciliar ni en alerta). */
export async function anularMovimiento(db, id, { usuario }) {
  return enTransaccion(db, async (tx) => {
    const mov = await tx.movimientoBancario.findFirst({ where: { id, eliminado: false } });
    if (!mov) throw error(404, 'Movimiento no encontrado');
    if (['CONCILIADO', 'ALERTA'].includes(mov.estado)) throw error(409, 'Un movimiento conciliado o en alerta no se anula.');
    await moverMovimiento(tx, id, ['NUEVO', 'SUGERIDO', 'SIN_COINCIDENCIA'], { eliminado: true, fechaEliminacion: new Date(), eliminadoPor: usuario });
    await tx.cuentaBancaria.update({ where: { id: mov.cuentaId }, data: { saldo: { decrement: Number(mov.monto) } } });
    return mov;
  });
}

/** confMov: cobra la cuenta elegida con el monto del movimiento (ingresos). */
export async function confirmarMovimiento(db, id, { cuotaId, usuario }) {
  return enTransaccion(db, async (tx) => {
    const mov = await tx.movimientoBancario.findFirst({ where: { id, eliminado: false }, include: { cuenta: { select: { moneda: true } } } });
    if (!mov) throw error(404, 'Movimiento no encontrado');
    if (Number(mov.monto) <= 0) throw error(400, 'Solo los ingresos se concilian con una cuenta por cobrar.');
    if (!['SUGERIDO', 'SIN_COINCIDENCIA'].includes(mov.estado)) throw error(409, 'Este movimiento no está por conciliar.');
    const elegida = Number(cuotaId || mov.cuotaId);
    if (!elegida) throw error(400, 'Elige la cuenta por cobrar');
    const cuota = await tx.cuotaPago.findFirst({ where: { id: elegida, eliminado: false }, select: { moneda: true } });
    if (!cuota) throw error(404, 'Cuenta por cobrar no encontrada');
    if (cuota.moneda !== mov.cuenta.moneda) throw error(400, 'La cuenta por cobrar está en otra moneda.');
    const { cuota: cobrada } = await registrarCobro(tx, {
      cuotaId: elegida, monto: Number(mov.monto), fecha: mov.fecha, referencia: `Banco: movimiento N.º ${mov.id}`, usuario,
    });
    await moverMovimiento(tx, id, ['SUGERIDO', 'SIN_COINCIDENCIA'], { estado: 'CONCILIADO', cuotaId: elegida });
    return { mov, cuota: cobrada };
  });
}

/** clasMov: concilia sin cuenta (comisión, otro ingreso, traslado…). */
export async function clasificarMovimiento(db, id, { nota }) {
  const mov = await db.movimientoBancario.findFirst({ where: { id, eliminado: false } });
  if (!mov) throw error(404, 'Movimiento no encontrado');
  if (['CONCILIADO', 'ALERTA'].includes(mov.estado)) throw error(409, 'Este movimiento ya está conciliado o en alerta.');
  const clasificacion = String(nota || '').trim().slice(0, 80) || (Number(mov.monto) < 0 ? 'Gasto bancario' : 'Otro ingreso');
  await moverMovimiento(db, id, ['NUEVO', 'SUGERIDO', 'SIN_COINCIDENCIA'], { estado: 'CONCILIADO', clasificacion, cuotaId: null });
  return { ...mov, clasificacion };
}

const resolverFila = (tx, id, quien) => tx.alerta.updateMany({
  where: { id, persistente: true, resuelta: false },
  data: { resuelta: true, resueltaPor: quien, resueltaEn: new Date(), leida: true },
});

/**
 * okAlerta. Pago sin aprobación: aprueba el gasto y, si tiene factura, lo paga;
 * el movimiento queda conciliado (sin factura, queda su alerta de factura). Si
 * el gasto ya no está abierto, el movimiento vuelve a «sin coincidencia».
 */
export async function resolverAlerta(db, id, { usuario, ahora }) {
  return enTransaccion(db, async (tx) => {
    const alerta = await tx.alerta.findFirst({ where: { id, persistente: true } });
    if (!alerta) throw error(404, 'Alerta no encontrada');
    if (alerta.resuelta) throw error(409, 'Esta alerta ya está resuelta.');
    if (alerta.tipo === 'pago_sin_factura') throw error(409, 'Se resuelve sola al registrar la factura del gasto.');
    let mensaje = 'Alerta resuelta';
    if (alerta.tipo === 'pago_sin_aprobacion' && alerta.movimientoId) {
      const mov = await tx.movimientoBancario.findFirst({ where: { id: alerta.movimientoId, eliminado: false, estado: 'ALERTA' } });
      const gasto = mov?.costoId ? await tx.costo.findFirst({ where: { id: mov.costoId, eliminado: false }, include: { colaborador: { select: { nombre: true } } } }) : null;
      if (mov && gasto && ['POR_APROBAR', 'APROBADA'].includes(gasto.estadoPago)) {
        if (gasto.estadoPago === 'POR_APROBAR') await aprobar(tx, gasto.id, usuario);
        if (tieneFactura(gasto)) {
          await pagar(tx, gasto.id, ahora);
          mensaje = `Gasto N.º ${gasto.id} aprobado, pagado y conciliado`;
        } else {
          await crearAlerta(tx, { tipo: 'pago_sin_factura', clave: `pago_sin_factura:${mov.id}`, mensaje: textoPagoSinFactura(gasto), movimientoId: mov.id, nivel: 'aviso' });
          mensaje = `Gasto N.º ${gasto.id} aprobado y conciliado; falta su factura para darlo por pagado`;
        }
        await moverMovimiento(tx, mov.id, ['ALERTA'], { estado: 'CONCILIADO' });
      } else if (mov) {
        await moverMovimiento(tx, mov.id, ['ALERTA'], { estado: 'SIN_COINCIDENCIA', costoId: null });
        mensaje = 'El gasto ya no está abierto: el movimiento queda por clasificar';
      }
    }
    await resolverFila(tx, id, usuario);
    return { alerta, mensaje };
  });
}

/**
 * Tras registrar la factura de un gasto: si salió del banco sin factura (D6c)
 * y ya está aprobado, se da por pagado y su alerta se resuelve. Devuelve el
 * gasto pagado o null.
 */
export async function pagarSiYaSalio(db, costoId, { usuario, ahora }) {
  return enTransaccion(db, async (tx) => {
    const mov = await tx.movimientoBancario.findFirst({ where: { costoId, eliminado: false, estado: 'CONCILIADO' } });
    if (!mov) return null;
    const gasto = await buscarGasto(tx, costoId);
    if (gasto.estadoPago !== 'APROBADA' || !tieneFactura(gasto)) return null;
    const pagado = await pagar(tx, costoId, ahora);
    const abiertas = await tx.alerta.findMany({ where: { tipo: 'pago_sin_factura', movimientoId: mov.id, resuelta: false } });
    for (const a of abiertas) await resolverFila(tx, a.id, usuario);
    return pagado;
  });
}

// ── Flujo de caja de 8 semanas (flujo() del Backoffice, §1.4) ──

/** Saldo de bancos en GTQ y si alguna cuenta tiene saldo capturado. */
export function saldoBancos(cuentas, tipoCambio) {
  return {
    banco: r2(cuentas.reduce((t, c) => t + aGTQ(Number(c.saldo), c.moneda, tipoCambio), 0)),
    conSaldo: cuentas.some((c) => c.saldoFecha),
  };
}

/**
 * Proyección semanal, todo en GTQ y por días enteros (`hoy` = día GT).
 *  - cuentas: CxC con saldo y fechaVencimiento (vencidas → semana 0).
 *  - fees: [{ dia, monto }] entradas ya calculadas (próximos cobros + crédito).
 *  - gastos: abiertos sin movimiento conciliado, por su vencimiento (o fecha).
 *  - fijos: [{ dia, monto }] fechas de pago aún no generadas (solo futuras).
 * Semana i = [hoy + 7i, hoy + 7i + 6]; saldo += entradas − salidas.
 */
export function proyectarFlujo({ hoy, banco, cuentas = [], fees = [], gastos = [], fijos = [], tipoCambio, semanas = 8 }) {
  let saldo = banco;
  const W = [];
  for (let i = 0; i < semanas; i++) {
    const a = hoy + 7 * i;
    const b = a + 6;
    const enSemana = (d) => (a <= d && d <= b) || (i === 0 && d < a);
    let entradas = 0;
    let salidas = 0;
    for (const c of cuentas) if (enSemana(diaDe(c.fechaVencimiento))) entradas += aGTQ(c.saldo, c.moneda, tipoCambio);
    for (const f of fees) if (enSemana(f.dia)) entradas += f.monto;
    for (const g of gastos) if (enSemana(diaDe(g.fechaVencimiento || g.fecha))) salidas += aGTQ(Number(g.monto), g.moneda, tipoCambio);
    for (const f of fijos) if (a <= f.dia && f.dia <= b) salidas += f.monto;
    saldo = r2(saldo + entradas - salidas);
    W.push({ desde: new Date(a * DIA_MS).toISOString().slice(0, 10), dia: a, entradas: r2(entradas), salidas: r2(salidas), saldo });
  }
  return W;
}

/** Primera semana bajo el mínimo y el texto de la alerta (a8), o null. */
export function semanaBajoMinimo(W, minimo) {
  const baja = W.find((w) => w.saldo < minimo);
  if (!baja) return null;
  return {
    semana: baja,
    mensaje: `El saldo proyectado baja a ${formatoMonto(baja.saldo)} la semana del ${diaCorto(baja.dia)}, debajo del mínimo de ${formatoMonto(minimo)}`,
  };
}

const MESES_FEE = 3; // addM(prox, k) para k = 0..2
const MESES_FIJOS = 4; // occ() del Backoffice: mes actual y 3 siguientes

/**
 * Entradas de fees: próximo cobro y los 2 siguientes, cada uno + los días de
 * crédito del cliente (D6a: 0 = contado, ya no 5). Solo con el ciclo
 * encendido: apagado, los meses del fee ya son cuotas pregeneradas (CxC).
 */
export function entradasDeFees(fees, { ahora, tipoCambio, diasCreditoDefault }) {
  const out = [];
  for (const fee of fees) {
    if (fee.estado !== 'ACTIVO') continue;
    const prox = proximoCobroDe(fee, { ahora, periodosVivos: fee.periodosVivos });
    const credito = diasCreditoEfectivos(fee.cliente?.diasCredito, diasCreditoDefault);
    for (let k = 0; k < MESES_FEE; k++) {
      const f = sumarMeses(prox, k, diaAncla(fee));
      if (fee.fechaFin && diaDe(f) > diaDe(fee.fechaFin)) break;
      out.push({ dia: diaDe(f) + credito, monto: r2(aGTQ(Number(fee.valorTotal), fee.moneda, tipoCambio)), feeId: fee.id });
    }
  }
  return out;
}

/** Fechas de pago de los fijos con monto cuyo mes aún no tiene su cuenta (F12: un día). */
export function salidasDeFijos(fijos, generadas, { hoy, tipoCambio }) {
  const base = new Date(hoy * DIA_MS);
  const out = [];
  for (const f of fijos) {
    if (!f.activo || !(Number(f.monto) > 0)) continue;
    for (let k = 0; k < MESES_FIJOS; k++) {
      const fecha = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + k, diaVencimiento(f)));
      const mes = fecha.toISOString().slice(0, 7);
      if (f.desde && mes < new Date(f.desde).toISOString().slice(0, 7)) continue;
      if (generadas.has(`${f.id}:${mes}`)) continue;
      out.push({ dia: diaDe(fecha), monto: montoGTQ(f, tipoCambio), gastoFijoId: f.id, mes });
    }
  }
  return out;
}

/** Lecturas + proyección de 8 semanas. `ahora` = ahoraGT(). */
export async function cargarFlujo(db, { ahora, deps = {} }) {
  const hoy = Math.floor(ahora.getTime() / DIA_MS);
  const { tipoCambio } = deps.config || await obtenerConfig();
  const { minimoCaja, diasCreditoDefault } = deps.finanzas || await obtenerFinanzas();
  const conCiclo = deps.cicloHabilitado ?? cicloFinancieroHabilitado();
  // Las cuentas de fijos en la papelera también cuentan como «generadas»: ese mes no se paga
  const [bancos, cuentas, gastos, fijos, fees, generadasVivas, generadasBorradas] = await Promise.all([
    db.cuentaBancaria.findMany({ where: { eliminado: false } }),
    cuentasConSaldo(db),
    gastosSinMovimiento(db),
    db.gastoFijo.findMany({ where: { eliminado: false, activo: true, monto: { gt: 0 } } }),
    conCiclo ? cargarFees(db, { soloActivos: true }) : [],
    db.costo.findMany({ where: { eliminado: false, gastoFijoId: { not: null } }, select: { gastoFijoId: true, mes: true } }),
    db.costo.findMany({ where: { eliminado: true, gastoFijoId: { not: null } }, select: { gastoFijoId: true, mes: true } }),
  ]);
  const generadas = new Set([...generadasVivas, ...generadasBorradas].map((c) => `${c.gastoFijoId}:${c.mes}`));
  const { banco, conSaldo: conSaldoBancario } = saldoBancos(bancos, tipoCambio);
  const semanas = proyectarFlujo({
    hoy, banco, cuentas, gastos, tipoCambio,
    fees: entradasDeFees(fees, { ahora, tipoCambio, diasCreditoDefault }),
    fijos: salidasDeFijos(fijos, generadas, { hoy, tipoCambio }),
  });
  return { banco, conSaldoBancario, minimo: minimoCaja, semanas, bajo: semanaBajoMinimo(semanas, minimoCaja) };
}
