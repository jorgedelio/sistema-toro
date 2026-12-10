// Inicio «dossier» y Tablero (TORO Backoffice, Fase 5).
//
// Inicio: saludo, frase de situación (frase(), F18), cuatro cifras, lo que hay
// que hacer por prioridad (F16, de services/pendientes.js), agenda de 7 días
// (F17), clientes con saldo y entregas de producción. Tablero: los
// indicadores del Backoffice, antigüedad de cartera y días para cobrar.
//
// Todo en GTQ (aGTQ con el tipo de cambio de Configuración) y por días
// enteros: el día de una fecha guardada es su fecha UTC; «hoy», el día GT.
// Las funciones puras se testean con datos sembrados; cargar*() leen.

import { aGTQ, r2 } from './fiscal.js';
import { DIA_MS } from '../automatizaciones/types.js';
import { lista } from './pendientes.js';
import { cuentasAbiertas } from './mensajes.js';
import { cargarFees, ingresoMensual } from './fees.js';
import { ESTADOS_ABIERTOS } from './cuentasPagar.js';
import { cargarFlujo } from './tesoreria.js';
import { obtenerConfig } from './config.js';
import { cicloFinancieroHabilitado } from '../automatizaciones/flags.js';

const DIAS_SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const diaDe = (fecha) => Math.floor(new Date(fecha).getTime() / DIA_MS);
const diaDeHoy = (ahora) => Math.floor(ahora.getTime() / DIA_MS);
const claveMes = (dia) => new Date(dia * DIA_MS).toISOString().slice(0, 7);
const suma = (l, f) => l.reduce((t, x) => t + f(x), 0);

/** Q0() del Backoffice: quetzales sin centavos («Q14,450»). */
export const q0 = (n) => `${n < 0 ? '-' : ''}Q${Math.round(Math.abs(n)).toLocaleString('en-US')}`;

/** Saludo según la hora de Guatemala. */
export function saludo(ahora) {
  const h = ahora.getUTCHours();
  return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
}

/** Emisión de una cuenta: la capturada, o la de envío, o su vencimiento (schema). */
export const emisionDe = (c) => c.fechaEmision || c.fechaEnvio || c.fechaVencimiento;

/**
 * frase() del Backoffice. `cuentas` = abiertas (saldo > 0) con cliente;
 * `emisiones` = cuentas con emisión en los próximos 7 días (F18).
 */
export function frase({ cuentas = [], emisiones = [], ahora, tipoCambio }) {
  const hoy = diaDeHoy(ahora);
  const dias = (c) => diaDe(c.fechaVencimiento) - hoy;
  const total = (l) => q0(suma(l, (c) => aGTQ(c.saldo, c.moneda, tipoCambio)));
  const nombres = (l) => lista([...new Set(l.map((c) => c.cliente.nombre))]);
  const vencidas = cuentas.filter((c) => dias(c) < 0);
  const hoyVencen = cuentas.filter((c) => dias(c) === 0);
  const semana = cuentas.filter((c) => dias(c) > 0 && dias(c) <= 7);
  const x = [];
  x.push(cuentas.length
    ? `Tienes ${total(cuentas)} por cobrar en ${cuentas.length} ${cuentas.length > 1 ? 'cuentas' : 'cuenta'}.`
    : 'No hay nada por cobrar: todo está al día.');
  if (vencidas.length) x.push(`${total(vencidas)} ya están vencidos (${nombres(vencidas)}).`);
  if (hoyVencen.length) x.push(`Hoy ${hoyVencen.length > 1 ? 'vencen' : 'vence'} ${total(hoyVencen)} de ${nombres(hoyVencen)}.`);
  else if (semana.length) x.push(`Esta semana vencen ${total(semana)}.`);
  const proxima = emisiones
    .filter((c) => { const n = diaDe(emisionDe(c)) - hoy; return n > 0 && n <= 7; })
    .sort((a, b) => diaDe(emisionDe(a)) - diaDe(emisionDe(b)))[0];
  if (proxima) {
    const d = new Date(diaDe(emisionDe(proxima)) * DIA_MS);
    x.push(`Próxima producción: ${proxima.cliente.nombre} el ${DIAS_SEMANA[d.getUTCDay()]} ${d.getUTCDate()}.`);
  }
  return x.join(' ');
}

/** Las cuatro cifras del Inicio (y base del Tablero). */
export function cifras({ cuentas = [], cobrosMes = [], fees = [], ahora, tipoCambio }) {
  const hoy = diaDeHoy(ahora);
  const gtq = (c) => aGTQ(c.saldo, c.moneda, tipoCambio);
  const vencidas = cuentas.filter((c) => diaDe(c.fechaVencimiento) < hoy);
  const { mensual, porArrancar } = ingresoMensual(fees, { ahora, tipoCambio });
  return {
    porCobrar: r2(suma(cuentas, gtq)),
    cuentasAbiertas: cuentas.length,
    vencido: r2(suma(vencidas, gtq)),
    cuentasVencidas: vencidas.length,
    // «Cobrado del mes» = Σ cobros con fecha en el mes (§1.4), no lo generado
    cobradoMes: r2(suma(cobrosMes, (k) => aGTQ(Number(k.monto), k.cuota?.moneda, tipoCambio))),
    ingresoMensual: mensual,
    ingresoPorArrancar: porArrancar,
  };
}

/** Clientes con saldo: más vencido primero, luego más saldo (top del Inicio). */
export function clientesConSaldo(cuentas, { ahora, tipoCambio, limite = 6 }) {
  const hoy = diaDeHoy(ahora);
  const porCliente = new Map();
  for (const c of cuentas) {
    const fila = porCliente.get(c.cliente.id) || { cliente: { id: c.cliente.id, nombre: c.cliente.nombre }, saldo: 0, vencido: 0, proxima: null };
    const monto = aGTQ(c.saldo, c.moneda, tipoCambio);
    fila.saldo += monto;
    const dias = diaDe(c.fechaVencimiento) - hoy;
    if (dias < 0) fila.vencido += monto;
    else if (!fila.proxima || dias < fila.proxima.dias) fila.proxima = { fechaVencimiento: c.fechaVencimiento, dias };
    porCliente.set(c.cliente.id, fila);
  }
  return [...porCliente.values()]
    .map((f) => ({ ...f, saldo: r2(f.saldo), vencido: r2(f.vencido) }))
    .sort((a, b) => b.vencido - a.vencido || b.saldo - a.saldo)
    .slice(0, limite);
}

/** Antigüedad de cartera del Tablero: por vencer / 1–30 / 31–60 / más de 60. */
export function antiguedadCartera(cuentas, { ahora, tipoCambio }) {
  const hoy = diaDeHoy(ahora);
  const rangos = [
    ['Por vencer', (n) => n >= 0],
    ['1–30 días', (n) => n < 0 && n >= -30],
    ['31–60 días', (n) => n < -30 && n >= -60],
    ['Más de 60', (n) => n < -60],
  ];
  return rangos.map(([rango, dentro]) => ({
    rango,
    monto: r2(suma(cuentas.filter((c) => dentro(diaDe(c.fechaVencimiento) - hoy)), (c) => aGTQ(c.saldo, c.moneda, tipoCambio))),
  }));
}

/**
 * Días para cobrar: promedio de días entre la emisión y el último cobro de las
 * cuentas cobradas (§1.4). `cuentas` = saldadas, con sus cobros activos.
 */
export function diasParaCobrar(cuentas) {
  const dias = cuentas
    .filter((c) => c.cobros?.length)
    .map((c) => Math.max(0, Math.max(...c.cobros.map((k) => diaDe(k.fecha))) - diaDe(emisionDe(c))));
  return dias.length ? Math.round(suma(dias, (d) => d) / dias.length) : null;
}

/** Entregas de producción sin completar que vencen en ≤ 7 días (o ya vencieron). */
export function entregasProduccion(unidades, { ahora, dias = 7 }) {
  const hoy = diaDeHoy(ahora);
  return unidades
    .filter((u) => !u.completada && u.fechaEntrega && diaDe(u.fechaEntrega) - hoy <= dias)
    .sort((a, b) => diaDe(a.fechaEntrega) - diaDe(b.fechaEntrega))
    .map((u) => ({
      id: u.id, nombre: u.nombre, etapa: u.etapa, fechaEntrega: u.fechaEntrega,
      dias: diaDe(u.fechaEntrega) - hoy,
      proyecto: { id: u.proyecto.id, nombre: u.proyecto.nombre }, cliente: u.proyecto.cliente?.nombre || null,
    }));
}

// ── Lecturas ──

const vivas = { eliminado: false, proyecto: { eliminado: false, cliente: { eliminado: false } } };
const SELECT_CLIENTE_CUOTA = { proyecto: { select: { cliente: { select: { id: true, nombre: true } } } } };

/** Rango UTC [inicio, fin) del mes de `dia` (un día entero). */
function rangoMes(dia) {
  const d = new Date(dia * DIA_MS);
  return { gte: new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)), lt: new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)) };
}

const cobrosDelMes = (db, hoy) => db.cobroCuota.findMany({
  where: { eliminado: false, fecha: rangoMes(hoy), cuota: vivas },
  select: { monto: true, cuota: { select: { moneda: true } } },
});

async function entregas(db, ahora) {
  const hoy = diaDeHoy(ahora);
  const unidades = await db.unidadProduccion.findMany({
    where: { completada: false, fechaEntrega: { lt: new Date((hoy + 8) * DIA_MS) }, proyecto: { eliminado: false } },
    include: { proyecto: { select: { id: true, nombre: true, cliente: { select: { nombre: true } } } } },
    orderBy: { fechaEntrega: 'asc' },
    take: 40,
  });
  return entregasProduccion(unidades, { ahora });
}

/**
 * Inicio. `verMontos` = quien cobra y no tiene restricción financiera: solo a
 * él le llegan frase, cifras y clientes con saldo; los demás ven sus
 * pendientes y las entregas de producción (el contenido cambia por rol).
 */
export async function cargarDossier(db, { ahora, verMontos, deps = {} }) {
  const produccion = await entregas(db, ahora);
  const base = { saludo: saludo(ahora), fecha: ahora.toISOString().slice(0, 10), produccion };
  if (!verMontos) return base;
  const hoy = diaDeHoy(ahora);
  const { tipoCambio } = deps.config || await obtenerConfig();
  const [cuentas, cobrosMes, fees, emisiones] = await Promise.all([
    cuentasAbiertas(db),
    cobrosDelMes(db, hoy),
    cargarFees(db, { soloActivos: true }),
    db.cuotaPago.findMany({
      where: { ...vivas, fechaEmision: { gte: new Date((hoy + 1) * DIA_MS), lt: new Date((hoy + 8) * DIA_MS) } },
      orderBy: { fechaEmision: 'asc' }, include: SELECT_CLIENTE_CUOTA,
    }),
  ]);
  return {
    ...base,
    frase: frase({ cuentas, emisiones: emisiones.map((c) => ({ ...c, cliente: c.proyecto.cliente })), ahora, tipoCambio }),
    cifras: cifras({ cuentas, cobrosMes, fees, ahora, tipoCambio }),
    clientesConSaldo: clientesConSaldo(cuentas, { ahora, tipoCambio }),
  };
}

/** Tablero: indicadores del Backoffice, flujo de 8 semanas y antigüedad. */
export async function cargarTablero(db, { ahora, deps = {} }) {
  const hoy = diaDeHoy(ahora);
  const config = deps.config || await obtenerConfig();
  const { tipoCambio } = config;
  const haceUnAnio = new Date((hoy - 365) * DIA_MS);
  const [cuentas, cobrosMes, fees, porPagar, cobradas, flujo] = await Promise.all([
    cuentasAbiertas(db),
    cobrosDelMes(db, hoy),
    cargarFees(db, { soloActivos: true }),
    db.costo.findMany({ where: { eliminado: false, estadoPago: { in: ESTADOS_ABIERTOS } }, select: { monto: true, moneda: true, estadoPago: true } }),
    // Días para cobrar sobre las cuentas saldadas en los últimos 12 meses
    db.cuotaPago.findMany({
      where: { ...vivas, estado: 'PAGADA', fechaPago: { gte: haceUnAnio } },
      select: { fechaEmision: true, fechaEnvio: true, fechaVencimiento: true, cobros: { where: { eliminado: false }, select: { fecha: true } } },
    }),
    (deps.cargarFlujo || cargarFlujo)(db, { ahora, deps: { config } }),
  ]);
  return {
    ...cifras({ cuentas, cobrosMes, fees, ahora, tipoCambio }),
    mes: claveMes(hoy),
    cicloAutomatico: deps.cicloHabilitado ?? cicloFinancieroHabilitado(),
    saldoBancos: flujo.conSaldoBancario ? flujo.banco : null,
    porPagar: r2(suma(porPagar, (g) => aGTQ(Number(g.monto), g.moneda, tipoCambio))),
    gastosPorAprobar: porPagar.filter((g) => g.estadoPago === 'POR_APROBAR').length,
    diasParaCobrar: diasParaCobrar(cobradas),
    antiguedad: antiguedadCartera(cuentas, { ahora, tipoCambio }),
    flujo: {
      conSaldoBancario: flujo.conSaldoBancario,
      minimoCaja: flujo.minimo,
      semanas: flujo.semanas.map(({ desde, entradas, salidas, saldo }) => ({ desde, entradas, salidas, saldo })),
    },
  };
}
