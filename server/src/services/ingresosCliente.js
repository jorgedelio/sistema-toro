// Ingresos por cliente (TORO Backoffice, Fase 5; vista «rent» del Backoffice).
//
// Por cliente, en GTQ: mensual hoy (fees activos ya arrancados, sin
// reembolsos), por arrancar (inicio futuro), pausado, reembolso de pauta
// (aparte: no es ingreso), cuotas únicas y costos directos de sus proyectos
// en el año, y su peso en el ingreso mensual. Más su contenido contratado.
// Desviación deliberada: cuotas únicas y costos directos se limitan al año en
// curso (el Backoffice sumaba todo el historial) para que sean comparables.

import { aGTQ, r2 } from './fiscal.js';
import { DIA_MS } from '../automatizaciones/types.js';
import { cargarFees } from './fees.js';
import { cuotasUnicas } from './presupuesto.js';
import { obtenerConfig } from './config.js';

const diaDe = (fecha) => Math.floor(new Date(fecha).getTime() / DIA_MS);
const suma = (l, f) => l.reduce((t, x) => t + f(x), 0);

export function ingresosPorCliente({ clientes = [], fees = [], unicas = [], costos = [], ahora, tipoCambio }) {
  const hoy = Math.floor(ahora.getTime() / DIA_MS);
  const gtq = (monto, moneda) => aGTQ(Number(monto), moneda, tipoCambio);
  const filas = clientes.map((c) => {
    const suyos = fees.filter((f) => f.clienteId === c.id);
    const ingreso = suyos.filter((f) => !f.esReembolso);
    const activos = ingreso.filter((f) => f.estado === 'ACTIVO');
    return {
      cliente: { id: c.id, nombre: c.nombre, activo: c.activo, preferenciaFactura: c.preferenciaFactura },
      contenido: Array.isArray(c.contenidoMensual) ? c.contenidoMensual : [],
      mensualHoy: r2(suma(activos.filter((f) => diaDe(f.fechaInicio) <= hoy), (f) => gtq(f.valorTotal, f.moneda))),
      mensualPorArrancar: r2(suma(activos.filter((f) => diaDe(f.fechaInicio) > hoy), (f) => gtq(f.valorTotal, f.moneda))),
      mensualPausado: r2(suma(ingreso.filter((f) => f.estado === 'PAUSADO'), (f) => gtq(f.valorTotal, f.moneda))),
      reembolsoPauta: r2(suma(suyos.filter((f) => f.esReembolso && f.estado === 'ACTIVO'), (f) => gtq(f.valorTotal, f.moneda))),
      cuotasUnicas: r2(suma(unicas.filter((u) => u.proyecto.clienteId === c.id), (u) => gtq(u.monto, u.moneda))),
      costosDirectos: r2(suma(costos.filter((g) => g.proyecto?.clienteId === c.id), (g) => gtq(g.monto, g.moneda))),
    };
  });
  const totalMensual = r2(suma(filas, (f) => f.mensualHoy));
  const conValor = (f) => f.mensualHoy || f.mensualPorArrancar || f.mensualPausado || f.reembolsoPauta || f.cuotasUnicas || f.costosDirectos;
  return {
    anio: new Date(hoy * DIA_MS).getUTCFullYear(),
    totalMensual,
    filas: filas
      .filter((f) => f.cliente.activo || conValor(f))
      .map((f) => ({ ...f, peso: totalMensual ? r2(f.mensualHoy / totalMensual * 100) : 0 }))
      .sort((a, b) => b.mensualHoy - a.mensualHoy || b.mensualPorArrancar - a.mensualPorArrancar || a.cliente.nombre.localeCompare(b.cliente.nombre, 'es')),
  };
}

export async function cargarIngresosPorCliente(db, { ahora, deps = {} }) {
  const { tipoCambio } = deps.config || await obtenerConfig();
  const anio = ahora.getUTCFullYear();
  const desde = Date.UTC(anio, 0, 1) / DIA_MS;
  const hasta = Date.UTC(anio, 11, 31) / DIA_MS;
  const [clientes, fees, unicas, costos] = await Promise.all([
    db.cliente.findMany({
      where: { eliminado: false },
      select: { id: true, nombre: true, activo: true, preferenciaFactura: true, contenidoMensual: true },
      orderBy: { nombre: 'asc' },
    }),
    cargarFees(db),
    cuotasUnicas(db, { desde, hasta }),
    db.costo.findMany({
      where: {
        eliminado: false, estadoPago: { not: 'RECHAZADA' }, proyectoId: { not: null },
        proyecto: { eliminado: false }, fecha: { gte: new Date(desde * DIA_MS), lt: new Date((hasta + 1) * DIA_MS) },
      },
      select: { monto: true, moneda: true, proyecto: { select: { clienteId: true } } },
    }),
  ]);
  return ingresosPorCliente({ clientes, fees, unicas, costos, ahora, tipoCambio });
}
