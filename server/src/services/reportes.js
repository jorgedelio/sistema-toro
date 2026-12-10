import { prisma } from '../db.js';
import { aGTQ, calcularImpuestos, redondear } from './fiscal.js';
import { costosConFijos } from './gastosFijos.js';
import { obtenerConfig } from './config.js';

// Todos los montos de reportes se expresan en GTQ (consolidación con tipo de cambio configurado).

const inicioAnio = (anio) => new Date(anio, 0, 1);
const finAnio = (anio) => new Date(anio + 1, 0, 1);

function mesesTranscurridos(desde, hasta = new Date()) {
  const d = new Date(desde);
  if (d > hasta) return 0;
  return (hasta.getFullYear() - d.getFullYear()) * 12 + (hasta.getMonth() - d.getMonth()) + 1;
}

// Costos fijos equivalentes mensuales (MENSUAL + ANUAL/12) en GTQ
function fijosMensualesGTQ(costos, tipoCambio) {
  let total = 0;
  for (const c of costos) {
    if (c.tipo !== 'FIJO') continue;
    const m = aGTQ(c.monto, c.moneda, tipoCambio);
    if (c.periodicidad === 'MENSUAL') total += m;
    else if (c.periodicidad === 'ANUAL') total += m / 12;
  }
  return redondear(total);
}

// ¿El proyecto recurrente está vigente en el mes dado?
function recurrenteVigente(p, inicioMes, finMes) {
  if (p.estado === 'PAUSADO') return false;
  if (p.estado === 'TERMINADO' && !p.fechaFin) return false;
  const ini = new Date(p.fechaInicio);
  const fin = p.fechaFin ? new Date(p.fechaFin) : null;
  return ini <= finMes && (!fin || fin >= inicioMes);
}

// Filtros reutilizables por cliente para las distintas entidades. Sin filtro de
// empresa: Toro es la empresa única (ver services/empresa.js).
function filtroProyecto(clienteId) {
  // eliminado:false también excluye cuotas de proyectos en la papelera (se usa como relación)
  const f = { eliminado: false };
  if (clienteId) f.clienteId = clienteId;
  return f;
}
// Un gasto rechazado (Fase 3A) nunca ocurrió: no cuenta como costo en ningún reporte
const SIN_RECHAZADOS = { estadoPago: { not: 'RECHAZADA' } };
// Gastos fijos (Fase 3B, D11): cada fijo activo cuenta como costo FIJO
// MENSUAL y sus cuentas generadas no se suman aparte. No son de ningún
// cliente: con filtro por cliente no aplican.
async function conFijos(costos, clienteId) {
  if (clienteId) return costos;
  return costosConFijos(costos, await prisma.gastoFijo.findMany({ where: { eliminado: false } }));
}

function filtroCosto(clienteId) {
  return clienteId ? { ...SIN_RECHAZADOS, proyecto: { clienteId } } : { ...SIN_RECHAZADOS };
}

// Meses que un costo periódico está activo dentro del rango [desde, hasta]
function mesesActivosEnRango(fecha, desde, hasta) {
  const inicio = fecha > desde ? fecha : desde;
  if (inicio > hasta) return 0;
  return (hasta.getFullYear() - inicio.getFullYear()) * 12 + (hasta.getMonth() - inicio.getMonth()) + 1;
}

const DIA_MS = 24 * 60 * 60 * 1000;

// Resuelve [desde, hasta] de strings YYYY-MM-DD opcionales; por defecto, todo el año en curso.
function resolverPeriodo(desde, hasta) {
  const ahora = new Date();
  const dDesde = desde ? new Date(desde) : new Date(ahora.getFullYear(), 0, 1);
  const dHasta = hasta
    ? new Date(new Date(hasta).getTime() + (DIA_MS - 1)) // fin del día indicado
    : new Date(ahora.getFullYear(), 11, 31, 23, 59, 59);
  return { dDesde, dHasta };
}

// Lista de meses calendario {anio, mes(0..11)} que intersecan el rango
function mesesEnRango(dDesde, dHasta) {
  const meses = [];
  let y = dDesde.getFullYear();
  let m = dDesde.getMonth();
  while (y < dHasta.getFullYear() || (y === dHasta.getFullYear() && m <= dHasta.getMonth())) {
    meses.push({ anio: y, mes: m });
    m += 1;
    if (m > 11) { m = 0; y += 1; }
  }
  return meses;
}

// ── Trayectoria mensual: ingreso y utilidad proyectados para los 12 meses ──
// El ingreso por proyecto sale de las cuotas (fecha de vencimiento); el recurrente
// se proyecta analíticamente desde fechaInicio/fechaFin, por eso la curva CAE
// cuando los proyectos terminan y muestra el "piso firme" recurrente.
export async function trayectoriaMensual({ anio, clienteId }) {
  const { tipoCambio } = await obtenerConfig();
  const fProy = filtroProyecto(clienteId);
  const [cuotasProyecto, recurrentes, costos] = await Promise.all([
    prisma.cuotaPago.findMany({
      where: {
        fechaVencimiento: { gte: inicioAnio(anio), lt: finAnio(anio) },
        proyecto: { tipo: 'PROYECTO', ...fProy },
      },
    }),
    prisma.proyecto.findMany({ where: { tipo: 'RECURRENTE', esReembolso: false, ...fProy } }),
    prisma.costo.findMany({ where: filtroCosto(clienteId) }).then((c) => conFijos(c, clienteId)),
  ]);

  const meses = Array.from({ length: 12 }, (_, i) => ({
    mes: i + 1,
    ingresoProyecto: 0,
    ingresoRecurrente: 0,
    ingreso: 0,
    costosDirectos: 0,
    costosFijos: 0,
    iva: 0,
    isr: 0,
    utilidad: 0,
  }));

  for (const c of cuotasProyecto) {
    const m = new Date(c.fechaVencimiento).getMonth();
    meses[m].ingresoProyecto += aGTQ(c.monto, c.moneda, tipoCambio);
  }

  for (const p of recurrentes) {
    const mensual = aGTQ(p.valorTotal, p.moneda, tipoCambio);
    for (let m = 0; m < 12; m++) {
      if (recurrenteVigente(p, new Date(anio, m, 1), new Date(anio, m + 1, 0))) {
        meses[m].ingresoRecurrente += mensual;
      }
    }
  }

  for (const c of costos) {
    const monto = aGTQ(c.monto, c.moneda, tipoCambio);
    const f = new Date(c.fecha);
    if (c.tipo === 'DIRECTO' || c.periodicidad === 'UNICA') {
      if (f.getFullYear() === anio) {
        const destino = c.tipo === 'DIRECTO' ? 'costosDirectos' : 'costosFijos';
        meses[f.getMonth()][destino] += monto;
      }
    } else {
      // FIJO MENSUAL o ANUAL: aplica cada mes desde su fecha de alta
      const mensual = c.periodicidad === 'ANUAL' ? monto / 12 : monto;
      for (let m = 0; m < 12; m++) {
        if (f <= new Date(anio, m + 1, 0)) meses[m].costosFijos += mensual;
      }
    }
  }

  for (const mes of meses) {
    mes.ingreso = redondear(mes.ingresoProyecto + mes.ingresoRecurrente);
    const { iva, isr } = calcularImpuestos(mes.ingreso);
    mes.iva = iva;
    mes.isr = isr;
    mes.ingresoProyecto = redondear(mes.ingresoProyecto);
    mes.ingresoRecurrente = redondear(mes.ingresoRecurrente);
    mes.costosDirectos = redondear(mes.costosDirectos);
    mes.costosFijos = redondear(mes.costosFijos);
    mes.utilidad = redondear(mes.ingreso - iva - isr - mes.costosDirectos - mes.costosFijos);
  }
  return meses;
}

// ── Utilidad de un proyecto (con overhead prorrateado por ingreso del año) ──
export async function utilidadDeProyecto(proyecto) {
  const { tipoCambio } = await obtenerConfig();
  const anio = new Date().getFullYear();

  const cuotas = proyecto.cuotas ?? await prisma.cuotaPago.findMany({ where: { proyectoId: proyecto.id } });
  const costos = (proyecto.costos ?? await prisma.costo.findMany({ where: { proyectoId: proyecto.id } }))
    .filter((c) => c.estadoPago !== 'RECHAZADA');

  const ingreso = cuotas.length
    ? cuotas.reduce((s, c) => s + aGTQ(c.monto, c.moneda, tipoCambio), 0)
    : aGTQ(proyecto.valorTotal, proyecto.moneda, tipoCambio);
  const cobrado = cuotas.filter((c) => c.estado === 'PAGADA')
    .reduce((s, c) => s + aGTQ(c.monto, c.moneda, tipoCambio), 0);
  const costosDirectos = costos.filter((c) => c.tipo === 'DIRECTO')
    .reduce((s, c) => s + aGTQ(c.monto, c.moneda, tipoCambio), 0);

  // Overhead: costos fijos del año prorrateados según el peso del ingreso del proyecto
  const [todasCuotas, costosFijos] = await Promise.all([
    prisma.cuotaPago.findMany({ where: { fechaVencimiento: { gte: inicioAnio(anio), lt: finAnio(anio) } } }),
    prisma.costo.findMany({ where: { tipo: 'FIJO', ...SIN_RECHAZADOS } }).then((c) => conFijos(c)),
  ]);
  const ingresoTotalAnio = todasCuotas.reduce((s, c) => s + aGTQ(c.monto, c.moneda, tipoCambio), 0);
  const fijosAnio = fijosMensualesGTQ(costosFijos, tipoCambio) * 12 +
    costosFijos.filter((c) => c.periodicidad === 'UNICA' && new Date(c.fecha).getFullYear() === anio)
      .reduce((s, c) => s + aGTQ(c.monto, c.moneda, tipoCambio), 0);
  const overhead = ingresoTotalAnio > 0 ? redondear(fijosAnio * (ingreso / ingresoTotalAnio)) : 0;

  const { iva, isr, base } = calcularImpuestos(ingreso);
  const utilidadBruta = redondear(ingreso - iva - isr - costosDirectos);
  const utilidadNeta = redondear(utilidadBruta - overhead);
  return {
    moneda: 'GTQ',
    ingreso: redondear(ingreso),
    cobrado: redondear(cobrado),
    base,
    iva,
    isr,
    costosDirectos: redondear(costosDirectos),
    utilidadBruta,
    overhead,
    utilidadNeta,
    margen: ingreso > 0 ? redondear((utilidadNeta / ingreso) * 100) : 0,
  };
}

// ── Utilidad por proyecto (tabla del reporte) ──
export async function utilidadPorProyecto() {
  const proyectos = await prisma.proyecto.findMany({
    include: { cliente: true, cuotas: true, costos: { where: SIN_RECHAZADOS } },
    orderBy: { fechaInicio: 'desc' },
  });
  const filas = [];
  for (const p of proyectos) {
    const u = await utilidadDeProyecto(p);
    filas.push({
      id: p.id,
      nombre: p.nombre,
      cliente: p.cliente.nombre,
      tipo: p.tipo,
      estado: p.estado,
      margenObjetivo: p.margenObjetivo ? Number(p.margenObjetivo) : null,
      ...u,
    });
  }
  return filas;
}

// ── Composición del ingreso del período: Recurrente vs. Proyecto ──
// El recurrente se proyecta analíticamente por mes; el ingreso por proyecto sale
// de las cuotas (vencimiento) dentro del período.
export async function composicionIngreso({ clienteId, desde, hasta } = {}) {
  const { tipoCambio } = await obtenerConfig();
  const { dDesde, dHasta } = resolverPeriodo(desde, hasta);
  const meses = mesesEnRango(dDesde, dHasta);
  const fProy = filtroProyecto(clienteId);

  const [proyectos, cuotas] = await Promise.all([
    prisma.proyecto.findMany({ where: { tipo: 'RECURRENTE', esReembolso: false, ...fProy } }),
    prisma.cuotaPago.findMany({
      where: { fechaVencimiento: { gte: dDesde, lte: dHasta }, proyecto: { tipo: 'PROYECTO', ...fProy } },
    }),
  ]);

  let totalRecurrente = 0;
  let totalProyecto = 0;

  for (const p of proyectos) {
    const mensual = aGTQ(p.valorTotal, p.moneda, tipoCambio);
    for (const { anio, mes } of meses) {
      if (recurrenteVigente(p, new Date(anio, mes, 1), new Date(anio, mes + 1, 0))) {
        totalRecurrente += mensual;
      }
    }
  }

  for (const c of cuotas) totalProyecto += aGTQ(c.monto, c.moneda, tipoCambio);

  const recurrente = redondear(totalRecurrente);
  const proyecto = redondear(totalProyecto);
  return { recurrente, proyecto, total: redondear(recurrente + proyecto) };
}

// ── Utilidad neta por proyecto en el período (ordenada de mayor a menor) ──
// Ingreso del período (cuotas o proyección recurrente), menos costos directos del período,
// IVA, ISR y overhead (costos fijos del período prorrateados por peso del ingreso).
export async function utilidadProyectosPeriodo({ clienteId, desde, hasta } = {}) {
  const { tipoCambio } = await obtenerConfig();
  const { dDesde, dHasta } = resolverPeriodo(desde, hasta);
  const meses = mesesEnRango(dDesde, dHasta);
  const fProy = filtroProyecto(clienteId);

  const [proyectos, costosFijos] = await Promise.all([
    prisma.proyecto.findMany({
      where: fProy,
      include: { cliente: true, cuotas: true, costos: { where: SIN_RECHAZADOS } },
    }),
    prisma.costo.findMany({ where: { tipo: 'FIJO', ...filtroCosto(clienteId) } }).then((c) => conFijos(c, clienteId)),
  ]);

  const datos = proyectos.map((p) => {
    let ingreso = 0;
    if (p.tipo === 'RECURRENTE') {
      const mensual = aGTQ(p.valorTotal, p.moneda, tipoCambio);
      for (const { anio, mes } of meses) {
        if (recurrenteVigente(p, new Date(anio, mes, 1), new Date(anio, mes + 1, 0))) ingreso += mensual;
      }
    } else {
      for (const c of p.cuotas) {
        const f = new Date(c.fechaVencimiento);
        if (f >= dDesde && f <= dHasta) ingreso += aGTQ(c.monto, c.moneda, tipoCambio);
      }
    }
    let costosDirectos = 0;
    for (const c of p.costos) {
      if (c.tipo !== 'DIRECTO') continue;
      const f = new Date(c.fecha);
      if (f >= dDesde && f <= dHasta) costosDirectos += aGTQ(c.monto, c.moneda, tipoCambio);
    }
    return { p, ingreso, costosDirectos };
  });

  // Costos fijos del período (overhead a prorratear)
  let fijosPeriodo = 0;
  for (const c of costosFijos) {
    const m = aGTQ(c.monto, c.moneda, tipoCambio);
    const f = new Date(c.fecha);
    if (c.periodicidad === 'UNICA') { if (f >= dDesde && f <= dHasta) fijosPeriodo += m; }
    else if (c.periodicidad === 'MENSUAL') fijosPeriodo += m * mesesActivosEnRango(f, dDesde, dHasta);
    else if (c.periodicidad === 'ANUAL') fijosPeriodo += (m / 12) * mesesActivosEnRango(f, dDesde, dHasta);
  }
  const ingresoTotal = datos.reduce((s, d) => s + d.ingreso, 0);

  return datos
    .filter((d) => d.ingreso > 0 || d.costosDirectos > 0) // solo proyectos con actividad en el período
    .map((d) => {
      const overhead = ingresoTotal > 0 ? redondear(fijosPeriodo * (d.ingreso / ingresoTotal)) : 0;
      const { iva, isr } = calcularImpuestos(d.ingreso);
      const utilidadNeta = redondear(d.ingreso - iva - isr - d.costosDirectos - overhead);
      return {
        id: d.p.id,
        nombre: d.p.nombre,
        cliente: d.p.cliente.nombre,
        tipo: d.p.tipo,
        ingreso: redondear(d.ingreso),
        costosDirectos: redondear(d.costosDirectos),
        iva,
        isr,
        overhead,
        utilidadNeta,
      };
    })
    .sort((a, b) => b.utilidadNeta - a.utilidadNeta);
}

// ── KPIs del dashboard ──
// Filtros: clienteId y período [desde, hasta] (strings YYYY-MM-DD opcionales;
// por defecto, todo el año en curso). Las métricas de flujo y conteo respetan el período;
// las de "punto en el tiempo" (MRR, clientes activos, meses de colchón) respetan el cliente.
export async function kpis({ clienteId, desde, hasta } = {}) {
  const { tipoCambio, umbralCaja } = await obtenerConfig();
  const ahora = new Date();
  const dDesde = desde ? new Date(desde) : new Date(ahora.getFullYear(), 0, 1);
  const dHasta = hasta
    ? new Date(new Date(hasta).getTime() + (24 * 60 * 60 * 1000 - 1)) // fin del día indicado
    : new Date(ahora.getFullYear(), 11, 31, 23, 59, 59);
  const anioRef = dHasta.getFullYear();

  const fProy = filtroProyecto(clienteId);
  const fRelProy = Object.keys(fProy).length ? { proyecto: fProy } : {};
  const fCotizOpp = clienteId ? { clienteId } : {};

  const [cobradoPeriodo, pendientesPeriodo, pagadasTotal, recurrentes, clientesActivos, cotizacionesEnviadas,
         oportunidades, costos, trayectoria] = await Promise.all([
    prisma.cuotaPago.findMany({ where: { estado: 'PAGADA', fechaPago: { gte: dDesde, lte: dHasta }, ...fRelProy } }),
    // Por cobrar: cuotas no pagadas (PENDIENTE, ENVIADA, VENCIDA) por vencimiento en el período
    prisma.cuotaPago.findMany({ where: { estado: { not: 'PAGADA' }, eliminado: false, fechaVencimiento: { gte: dDesde, lte: dHasta }, ...fRelProy } }),
    prisma.cuotaPago.findMany({ where: { estado: 'PAGADA', ...fRelProy } }),
    prisma.proyecto.findMany({ where: { tipo: 'RECURRENTE', estado: 'ACTIVO', esReembolso: false, ...fProy } }),
    prisma.cliente.count({ where: { activo: true, ...(clienteId ? { id: clienteId } : {}) } }),
    prisma.cotizacion.count({ where: { estado: { not: 'BORRADOR' }, fecha: { gte: dDesde, lte: dHasta }, ...fCotizOpp } }),
    prisma.oportunidad.findMany({ where: { fechaCreacion: { gte: dDesde, lte: dHasta }, ...fCotizOpp } }),
    prisma.costo.findMany({ where: filtroCosto(clienteId) }).then((c) => conFijos(c, clienteId)),
    trayectoriaMensual({ anio: anioRef, clienteId }),
  ]);

  const facturacionTotal = redondear(cobradoPeriodo.reduce((s, c) => s + aGTQ(c.monto, c.moneda, tipoCambio), 0));
  const facturasPorCobrar = redondear(pendientesPeriodo.reduce((s, c) => s + aGTQ(c.monto, c.moneda, tipoCambio), 0));
  const mrr = redondear(recurrentes.reduce((s, p) => s + aGTQ(p.valorTotal, p.moneda, tipoCambio), 0));

  // Proyección anual: siempre el año completo, ignora filtro de mes
  const utilidadNeta = redondear(trayectoria.reduce((s, m) => s + m.utilidad, 0));

  const reuniones = oportunidades.filter((o) => o.etapa !== 'CONTACTO_ESTABLECIDO').length;
  const ganadas = oportunidades.filter((o) => o.etapa === 'CIERRE_GANADO').length;
  const perdidas = oportunidades.filter((o) => o.etapa === 'CIERRE_PERDIDO').length;
  const conversion = ganadas + perdidas > 0 ? redondear((ganadas / (ganadas + perdidas)) * 100) : null;

  // Flujo de efectivo del período: cobrado − impuestos − costos incurridos en el rango
  const cobrado = cobradoPeriodo.reduce((s, c) => s + aGTQ(c.monto, c.moneda, tipoCambio), 0);
  const { iva: ivaPeriodo, isr: isrPeriodo } = calcularImpuestos(cobrado);
  let costosPeriodo = 0;
  for (const c of costos) {
    const m = aGTQ(c.monto, c.moneda, tipoCambio);
    const f = new Date(c.fecha);
    if (c.periodicidad === 'UNICA') { if (f >= dDesde && f <= dHasta) costosPeriodo += m; }
    else if (c.periodicidad === 'MENSUAL') costosPeriodo += m * mesesActivosEnRango(f, dDesde, dHasta);
    else if (c.periodicidad === 'ANUAL') costosPeriodo += (m / 12) * mesesActivosEnRango(f, dDesde, dHasta);
  }
  const flujoEfectivo = redondear(cobrado - ivaPeriodo - isrPeriodo - costosPeriodo);

  // Reserva acumulada (runway): todo lo cobrado − impuestos − costos acumulados, para meses de colchón
  let costosAcumulados = 0;
  for (const c of costos) {
    const m = aGTQ(c.monto, c.moneda, tipoCambio);
    if (c.periodicidad === 'MENSUAL') costosAcumulados += m * mesesTranscurridos(c.fecha);
    else if (c.periodicidad === 'ANUAL') costosAcumulados += m * Math.max(1, Math.ceil(mesesTranscurridos(c.fecha) / 12));
    else costosAcumulados += m;
  }
  const pagosRecibidos = pagadasTotal.reduce((s, c) => s + aGTQ(c.monto, c.moneda, tipoCambio), 0);
  const { iva, isr } = calcularImpuestos(pagosRecibidos);

  const ingresoAcumulado = redondear(pagosRecibidos);
  const cajaAcumulada = redondear(pagosRecibidos - iva - isr - costosAcumulados);

  const fijosMensuales = fijosMensualesGTQ(costos, tipoCambio);
  const mesesColchon = fijosMensuales > 0 ? redondear(cajaAcumulada / fijosMensuales) : null;

  return {
    moneda: 'GTQ',
    facturacionTotal,
    facturasPorCobrar,
    ingresosRecurrentes: mrr,
    utilidadNeta,
    clientesActivos,
    propuestasEnviadas: cotizacionesEnviadas,
    reunionesComerciales: reuniones,
    conversionVentas: conversion,
    cajaDisponible: flujoEfectivo, // "Flujo de efectivo" del período
    cajaAcumulada, // reserva acumulada (alerta de umbral y meses de colchón)
    ingresoAcumulado,
    mesesColchon,
    umbralCaja,
    fijosMensuales,
  };
}

// Años con datos (para el selector del dashboard): desde el más antiguo hasta el actual
export async function aniosDisponibles() {
  const [proy, cuota] = await Promise.all([
    prisma.proyecto.aggregate({ _min: { fechaInicio: true } }),
    prisma.cuotaPago.aggregate({ _min: { fechaVencimiento: true }, _max: { fechaVencimiento: true } }),
  ]);
  const actual = new Date().getFullYear();
  const candidatosMin = [proy._min.fechaInicio, cuota._min.fechaVencimiento].filter(Boolean).map((d) => d.getFullYear());
  const candidatosMax = [cuota._max.fechaVencimiento].filter(Boolean).map((d) => d.getFullYear());
  const min = candidatosMin.length ? Math.min(...candidatosMin, actual) : actual;
  const max = Math.max(actual, ...candidatosMax, actual);
  const anios = [];
  for (let y = max; y >= min; y--) anios.push(y);
  return anios;
}

// ── Reporte de impuestos por período (criterio de lo percibido: cuotas pagadas) ──
// Un solo total del período (antes se desglosaba por empresa).
export async function impuestosPorPeriodo({ desde, hasta }) {
  const { tipoCambio } = await obtenerConfig();
  const cuotas = await prisma.cuotaPago.findMany({
    where: {
      estado: 'PAGADA',
      // `hasta` incluye todo el día indicado (misma convención que kpis/composición):
      // con new Date(hasta) a secas quedaban fuera los pagos de ese mismo día
      fechaPago: { gte: new Date(desde), lte: new Date(new Date(hasta).getTime() + (DIA_MS - 1)) },
    },
  });
  const ingreso = cuotas.reduce((s, c) => s + aGTQ(c.monto, c.moneda, tipoCambio), 0);
  return { total: calcularImpuestos(ingreso) };
}

// ── Flujo de caja real mensual (cobrado vs egresos, saldo acumulado) ──
export async function flujoCaja({ anio }) {
  const { tipoCambio } = await obtenerConfig();
  const desde = inicioAnio(anio);
  const hasta = finAnio(anio);
  const [cuotas, costos] = await Promise.all([
    prisma.cuotaPago.findMany(),
    prisma.costo.findMany({ where: SIN_RECHAZADOS }),
  ]);

  const enAnio = (f) => { const d = new Date(f); return d >= desde && d < hasta; };
  const meses = Array.from({ length: 12 }, (_, i) => ({ mes: i + 1, cobrado: 0, porCobrar: 0, costosFijos: 0, costosDirectos: 0 }));

  for (const c of cuotas) {
    const monto = aGTQ(c.monto, c.moneda, tipoCambio);
    if (c.estado === 'PAGADA' && c.fechaPago && enAnio(c.fechaPago)) meses[new Date(c.fechaPago).getMonth()].cobrado += monto;
    else if (c.estado === 'PENDIENTE' && c.fechaVencimiento && enAnio(c.fechaVencimiento)) meses[new Date(c.fechaVencimiento).getMonth()].porCobrar += monto;
  }
  for (const c of costos) {
    if (!c.fecha || !enAnio(c.fecha)) continue;
    const monto = aGTQ(c.monto, c.moneda, tipoCambio);
    const m = new Date(c.fecha).getMonth();
    if (c.tipo === 'FIJO') meses[m].costosFijos += monto; else meses[m].costosDirectos += monto;
  }

  const hoy = new Date();
  const esAnioActual = anio === hoy.getFullYear();
  let saldo = 0;
  return meses.map((m) => {
    const { iva, isr } = calcularImpuestos(m.cobrado);
    const totalIngresos = m.cobrado + m.porCobrar;
    const totalEgresos = m.costosFijos + m.costosDirectos + iva + isr;
    const ganancia = m.cobrado - totalEgresos;
    const margen = m.cobrado > 0 ? (ganancia / m.cobrado) * 100 : 0;
    saldo += ganancia;
    return {
      mes: m.mes,
      cobrado: redondear(m.cobrado),
      porCobrar: redondear(m.porCobrar),
      totalIngresos: redondear(totalIngresos),
      costosFijos: redondear(m.costosFijos),
      costosDirectos: redondear(m.costosDirectos),
      iva: redondear(iva),
      isr: redondear(isr),
      totalEgresos: redondear(totalEgresos),
      ganancia: redondear(ganancia),
      margen: redondear(margen),
      saldoAcumulado: redondear(saldo),
      proyectado: esAnioActual && m.mes === hoy.getMonth() + 1,
    };
  });
}
