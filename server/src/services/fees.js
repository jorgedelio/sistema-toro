// Fees recurrentes del TORO Backoffice (Fase 2D, regla a3).
//
// Un fee = un Proyecto RECURRENTE: `valorTotal` es el monto mensual,
// `estado` ACTIVO/PAUSADO es el interruptor y `proximoCobro` la fecha en que
// se genera la siguiente cuenta. Diferencias deliberadas con el Backoffice:
//  - D21: la emisión es la fecha del fee (no el día en que corre el ciclo), así
//    un ciclo atrasado no amontona vencimientos.
//  - F3: el mes siguiente se ancla al día de `fechaInicio` (un fee del 31 vuelve
//    al 31 tras febrero).
//  - Fee sin `proximoCobro` (proyectos recurrentes previos): arranca en el primer
//    mes desde el actual que no tenga ya su cuenta. No rellena meses pasados.
//
// D1: con FINANZAS_CICLO_ENABLED encendido, este es el único generador de cuotas
// de los recurrentes; services/recurrentes.js (pregenerar el año) queda inerte y
// las cuotas futuras que había pregenerado, sin cobros, pasan a la papelera.
//
// Las fechas son «fechas de día» (su fecha UTC, como los vencimientos a mano);
// «hoy» es el día GT. Ver CLAUDE.md, principio 3.

import { DIA_MS } from '../automatizaciones/types.js';
import { sumarMeses, fechaVencimiento, aGTQ, r2 } from './fiscal.js';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const ORIGEN_FEE = 'FEE_RECURRENTE';
export const ELIMINADO_POR_FEES = 'Automatización: fees recurrentes';
// Tope de meses por fee en una corrida: un fee con fecha muy vieja no genera cientos de cuentas.
const MAX_MESES = 24;

const diaDe = (fecha) => Math.floor(new Date(fecha).getTime() / DIA_MS);
/** Medianoche UTC del día de una fecha (forma canónica de proximoCobro). */
export const soloDia = (fecha) => new Date(diaDe(fecha) * DIA_MS);
export const periodoDe = (fecha) => new Date(fecha).toISOString().slice(0, 7);
export const descripcionFee = (fecha) => {
  const d = new Date(fecha);
  return `Mensualidad ${MESES[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};
export const diaAncla = (fee) => new Date(fee.fechaInicio).getUTCDate();

/**
 * Próximo cobro efectivo de un fee. Con `proximoCobro` es ese; si no, el día
 * ancla en el primer mes desde el actual (y desde el inicio) cuyo periodo no
 * tenga ya una cuenta viva (`periodosVivos`).
 */
export function proximoCobroDe(fee, { ahora, periodosVivos = new Set() }) {
  if (fee.proximoCobro) return soloDia(fee.proximoCobro);
  const ancla = diaAncla(fee);
  const hoy = new Date(diaDe(ahora) * DIA_MS);
  const inicio = soloDia(fee.fechaInicio);
  let f = inicio;
  if (f < hoy) {
    // El día ancla en el mes actual (recortado a su último día)
    f = sumarMeses(new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), 1)), 0, ancla);
    if (f < inicio) f = inicio;
  }
  for (let i = 0; i < MAX_MESES && periodosVivos.has(periodoDe(f)); i++) f = sumarMeses(f, 1, ancla);
  return f;
}

/**
 * Cuentas que el fee debe generar hasta hoy (while prox ≤ hoy del Backoffice),
 * cada una con el próximo cobro que deja. Vacío si el fee no está activo.
 */
export function cuentasPendientesDeFee(fee, { ahora, periodosVivos, diasCreditoDefault = 5 }) {
  if (fee.estado !== 'ACTIVO') return [];
  const hoy = diaDe(ahora);
  const fin = fee.fechaFin ? diaDe(fee.fechaFin) : Infinity;
  const ancla = diaAncla(fee);
  const cuentas = [];
  let prox = proximoCobroDe(fee, { ahora, periodosVivos });
  while (diaDe(prox) <= hoy && diaDe(prox) <= fin && cuentas.length < MAX_MESES) {
    const siguiente = sumarMeses(prox, 1, ancla);
    cuentas.push({
      periodo: periodoDe(prox),
      fechaEmision: prox,
      fechaVencimiento: fechaVencimiento(prox, fee.cliente?.diasCredito, diasCreditoDefault),
      descripcion: descripcionFee(prox),
      monto: Number(fee.valorTotal),
      moneda: fee.moneda,
      sinFactura: fee.cliente?.preferenciaFactura === 'NO',
      reembolso: !!fee.esReembolso,
      siguiente,
    });
    prox = siguiente;
  }
  return cuentas;
}

/** Fechas en que el fee generará cuenta dentro de los próximos `dias` (agenda F17). */
export function cobrosProximosDeFee(fee, { ahora, periodosVivos, dias = 7 }) {
  if (fee.estado !== 'ACTIVO') return [];
  const hoy = diaDe(ahora);
  const fin = fee.fechaFin ? diaDe(fee.fechaFin) : Infinity;
  const ancla = diaAncla(fee);
  const fechas = [];
  let f = proximoCobroDe(fee, { ahora, periodosVivos });
  for (let i = 0; i < MAX_MESES && diaDe(f) <= hoy + dias && diaDe(f) <= fin; i++) {
    if (diaDe(f) >= hoy) fechas.push(f);
    f = sumarMeses(f, 1, ancla);
  }
  return fechas;
}

// ── Lecturas ──

/**
 * Ingreso mensual (MRR) del Backoffice: fees activos sin reembolsos; los de
 * inicio futuro van aparte como «por arrancar». En GTQ.
 */
export function ingresoMensual(fees, { ahora, tipoCambio }) {
  const hoy = diaDe(ahora);
  let mensual = 0;
  let porArrancar = 0;
  for (const f of fees) {
    if (f.estado !== 'ACTIVO' || f.esReembolso) continue;
    const monto = aGTQ(Number(f.valorTotal), f.moneda, tipoCambio);
    if (diaDe(f.fechaInicio) > hoy) porArrancar += monto;
    else mensual += monto;
  }
  return { mensual: r2(mensual), porArrancar: r2(porArrancar) };
}

export const INCLUDE_FEE = { cliente: { select: { id: true, nombre: true, diasCredito: true, preferenciaFactura: true } } };

/** Fees (proyectos RECURRENTE no terminados) con sus periodos con cuenta viva. */
export async function cargarFees(db, { soloActivos = false } = {}) {
  const fees = await db.proyecto.findMany({
    where: {
      eliminado: false, tipo: 'RECURRENTE', cliente: { eliminado: false },
      estado: soloActivos ? 'ACTIVO' : { in: ['ACTIVO', 'PAUSADO'] },
    },
    include: INCLUDE_FEE,
    orderBy: [{ cliente: { nombre: 'asc' } }, { id: 'asc' }],
  });
  if (!fees.length) return [];
  const cuotas = await db.cuotaPago.findMany({
    where: { eliminado: false, proyectoId: { in: fees.map((f) => f.id) }, periodo: { not: null } },
    select: { proyectoId: true, periodo: true },
  });
  return fees.map((f) => ({
    ...f,
    periodosVivos: new Set(cuotas.filter((c) => c.proyectoId === f.id).map((c) => c.periodo)),
  }));
}

/**
 * Cuotas que pregeneró el sistema anterior (el año por adelantado) para meses
 * posteriores al actual, sin cobros: con el ciclo encendido sobran (D1).
 */
export function wherePregeneradas(ahora) {
  const mesActual = periodoDe(new Date(diaDe(ahora) * DIA_MS));
  return {
    eliminado: false, origen: ORIGEN_FEE, estado: 'PENDIENTE', periodo: { gt: mesActual },
    cobros: { none: { eliminado: false } },
    proyecto: { tipo: 'RECURRENTE' },
  };
}

/**
 * Próximo cobro al reactivar un fee pausado: el guardado si aún no pasó; si
 * pasó, el siguiente día ancla desde hoy. Diferencia deliberada con togRec del
 * Backoffice, que conservaba la fecha vieja y al reactivar cobraba de golpe los
 * meses en pausa.
 */
export function proximoAlReactivar(fee, { ahora, periodosVivos }) {
  const ancla = diaAncla(fee);
  let f = proximoCobroDe(fee, { ahora, periodosVivos });
  for (let i = 0; i < 120 && diaDe(f) < diaDe(ahora); i++) f = sumarMeses(f, 1, ancla);
  return f;
}
