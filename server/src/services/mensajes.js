// Mensajes y secuencia de cobranza (TORO Backoffice, Fase 2B).
//
// Una sola fuente para los textos (plantillas de §1.4 del plan, portadas tal
// cual de app.py) y para la secuencia −3/0/+7/+15/+30: la usan la regla
// recordatorio-cobro, el «Recordar ahora» manual, los estados de cuenta y la
// tabla de la pantalla Cobranza. Funciones puras salvo las que reciben `db`.

import { DIA_MS } from '../automatizaciones/types.js';
import { INCLUDE_COBROS, conSaldo, formatoMonto } from './cuentasCobrar.js';
import { r2 } from './fiscal.js';

/** Etapas de la secuencia, en días respecto del vencimiento (ETAPAS del Backoffice). */
export const ETAPAS = [-3, 0, 7, 15, 30];
export const REGLA_RECORDATORIO = 'recordatorio-cobro';
export const periodoEtapa = (etapa) => `etapa:${etapa}`;

const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

// Un vencimiento es un día de calendario. Se guarda a medianoche UTC (cuentas
// capturadas a mano: fecha('YYYY-MM-DD')) o a medianoche GT = 06:00Z (cuotas
// recurrentes); en ambos casos su fecha UTC es el día correcto, como lo
// muestra fechaDia() en el cliente. Pasarlo a hora GT lo correría un día
// atrás. «Hoy», en cambio, sí es el día de Guatemala (ahoraGT).
const diaCuenta = (fecha) => Math.floor(new Date(fecha).getTime() / DIA_MS);
const diaDeAhora = (ahoraGT) => Math.floor(ahoraGT.getTime() / DIA_MS);

/** «3 dic»: fmt() del Backoffice, sobre el día de calendario de la fecha. */
export function fechaCorta(fecha) {
  const d = new Date(fecha);
  return `${d.getUTCDate()} ${MESES_CORTOS[d.getUTCMonth()]}`;
}

/** Días de atraso (`late` del Backoffice): negativo = faltan días, 0 = vence hoy. */
export const diasDeAtraso = (fechaVencimiento, ahoraGT) => diaDeAhora(ahoraGT) - diaCuenta(fechaVencimiento);

/** Concepto de una cuenta: «Proyecto · descripción» (el Backoffice guarda uno solo). */
export const conceptoCuenta = (cuota) =>
  (cuota.descripcion ? `${cuota.proyecto.nombre} · ${cuota.descripcion}` : cuota.proyecto.nombre);

export const canalDeEtapa = (etapa) => (etapa <= 0 ? 'CORREO' : 'WHATSAPP_CORREO');

export const etiquetaEtapa = (etapa) =>
  (etapa < 0 ? '3 días antes' : etapa === 0 ? 'día de vencimiento' : `${etapa} días vencida`);

/**
 * Texto del recordatorio (texto_cobro del Backoffice). Elige la frase por los
 * días reales de atraso: con el ciclo al día coincide con la etapa; si el ciclo
 * se atrasó, el Backoffice podía decir «vence hoy» de una cuenta ya vencida.
 */
export function textoRecordatorio({ cliente, cuenta, late }) {
  const quien = cliente.contacto || cliente.nombre;
  const fecha = fechaCorta(cuenta.fechaVencimiento);
  const cuando = late < 0 ? `vence el ${fecha}`
    : late === 0 ? 'vence hoy'
      : `venció el ${fecha} (hace ${late} ${late === 1 ? 'día' : 'días'})`;
  return `Hola ${quien}, le saludamos de TORO Content Factory. Le recordamos que el pago de ` +
    `${formatoMonto(cuenta.saldo, cuenta.moneda)} (${cuenta.concepto}) ${cuando}. ` +
    'Si ya realizó el pago, por favor envíenos la boleta. ¡Gracias!';
}

/** Total por moneda: «Q1,000.00» o «Q1,000.00 + $200.00» (el Backoffice solo tenía quetzales). */
export function totalPorMoneda(cuentas) {
  const porMoneda = new Map();
  for (const c of cuentas) porMoneda.set(c.moneda, r2((porMoneda.get(c.moneda) || 0) + c.saldo));
  return [...porMoneda].map(([moneda, total]) => formatoMonto(total, moneda)).join(' + ');
}

/** Texto del estado de cuenta (acción `estados` del Backoffice). */
export function textoEstadoCuenta({ cliente, cuentas }) {
  const lineas = cuentas
    .map((c) => `${c.concepto} ${formatoMonto(c.saldo, c.moneda)}, vence ${fechaCorta(c.fechaVencimiento)}`)
    .join('; ');
  return `Hola ${cliente.contacto || cliente.nombre}, le compartimos su estado de cuenta con TORO Content Factory: ` +
    `${lineas}. Total pendiente: ${totalPorMoneda(cuentas)}. ¡Gracias!`;
}

/**
 * Qué hace el ciclo con una cuenta (a4 + F4): de las etapas ya alcanzadas
 * prepara SOLO la última, y marca todas. Si la última ya estaba marcada, nada.
 * @param {number} late @param {Set<number>} marcadas
 * @returns {{ preparar: number, marcar: number[] } | null}
 */
export function etapasPorPreparar(late, marcadas) {
  const alcanzadas = ETAPAS.filter((s) => late >= s);
  const ultima = alcanzadas[alcanzadas.length - 1];
  if (ultima === undefined || marcadas.has(ultima)) return null;
  return { preparar: ultima, marcar: alcanzadas.filter((s) => s !== ultima && !marcadas.has(s)) };
}

/**
 * Secuencia y siguiente paso para la tabla de Cobranza (F6): relleno =
 * preparada, resaltada = debida y aún sin preparar.
 */
export function secuenciaDe({ fechaVencimiento, late, marcadas }) {
  const etapas = ETAPAS.map((s) => ({ etapa: s, preparada: marcadas.has(s), debida: !marcadas.has(s) && late >= s }));
  const siguiente = ETAPAS.find((s) => !marcadas.has(s));
  let siguientePaso;
  if (siguiente === undefined) siguientePaso = 'Escalar: llamada de Gerencia';
  else if (late >= siguiente) siguientePaso = 'Se prepara en el próximo ciclo';
  else siguientePaso = `Recordatorio ${fechaCorta(new Date(new Date(fechaVencimiento).getTime() + siguiente * DIA_MS))}`;
  return { etapas, siguientePaso };
}

/** Etapas ya marcadas (SUCCESS en el ledger) por cuota: Map<cuotaId, Set<etapa>>. */
export async function etapasMarcadas(db, cuotaIds) {
  const mapa = new Map(cuotaIds.map((id) => [id, new Set()]));
  if (!cuotaIds.length) return mapa;
  const filas = await db.automatizacionEjecucion.findMany({
    where: { reglaKey: REGLA_RECORDATORIO, status: 'SUCCESS', entidadId: { in: cuotaIds.map(String) } },
    select: { entidadId: true, periodo: true },
  });
  for (const f of filas) {
    const etapa = Number(f.periodo.replace('etapa:', ''));
    if (Number.isFinite(etapa)) mapa.get(Number(f.entidadId))?.add(etapa);
  }
  return mapa;
}

const SELECT_CLIENTE = { id: true, nombre: true, contacto: true, email: true, telefono: true };

/**
 * Cuentas abiertas (saldo > 0) por vencimiento, con concepto, saldo y cliente.
 * Misma base para la secuencia, el ciclo, los estados de cuenta y las imágenes.
 */
export async function cuentasAbiertas(db, { clienteId, cuotaId, selectCliente = SELECT_CLIENTE } = {}) {
  const where = { eliminado: false, estado: { not: 'PAGADA' }, proyecto: { eliminado: false, cliente: { eliminado: false } } };
  if (clienteId) where.proyecto.clienteId = Number(clienteId);
  if (cuotaId) where.id = Number(cuotaId);
  const cuotas = await db.cuotaPago.findMany({
    where,
    orderBy: { fechaVencimiento: 'asc' },
    include: { ...INCLUDE_COBROS, proyecto: { select: { nombre: true, cliente: { select: selectCliente } } } },
  });
  return cuotas
    .map((c) => ({ ...conSaldo(c), concepto: conceptoCuenta(c), cliente: c.proyecto.cliente }))
    .filter((c) => c.saldo > 0);
}
