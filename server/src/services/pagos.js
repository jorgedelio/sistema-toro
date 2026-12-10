// «Pausar» y la vista «Clientes y pagos» del TORO Backoffice (Fase 2D).
//
// «Pausar» NO se almacena (D22, F7): un cliente está en pausa si tiene alguna
// cuenta con saldo vencida hace más de 30 días. Se deriva al leer, así aparece
// y desaparece sola (el Backoffice lo recalculaba en cada ciclo, regla a5).

import { cuentasAbiertas, diasDeAtraso } from './mensajes.js';
import { aGTQ, redondear } from './fiscal.js';
import { INCLUDE_COBROS, conSaldo } from './cuentasCobrar.js';
import { DIA_MS } from '../automatizaciones/types.js';

export const DIAS_PAUSA = 30;

export const enPausa = (cuenta, ahora) => cuenta.saldo > 0 && diasDeAtraso(cuenta.fechaVencimiento, ahora) > DIAS_PAUSA;

/** Map clienteId → { id, nombre, diasMaximo } de los clientes en pausa. */
export async function clientesEnPausa(db, { ahora }) {
  const pausados = new Map();
  for (const c of await cuentasAbiertas(db, { selectCliente: { id: true, nombre: true } })) {
    if (!enPausa(c, ahora)) continue;
    const dias = diasDeAtraso(c.fechaVencimiento, ahora);
    const previo = pausados.get(c.cliente.id);
    if (!previo || dias > previo.diasMaximo) pausados.set(c.cliente.id, { id: c.cliente.id, nombre: c.cliente.nombre, diasMaximo: dias });
  }
  return pausados;
}

/**
 * Estado del cliente en el mes (filaCliente del Backoffice), primer caso que
 * aplique: Pausar → Vencido → Abonado → Pendiente → Al día → Sin cuentas.
 */
export function estadoCliente({ pausa, vencido, abonada, saldo, tieneCuentas }) {
  if (pausa) return 'PAUSAR';
  if (vencido > 0) return 'VENCIDO';
  if (abonada) return 'ABONADO';
  if (saldo > 0) return 'PENDIENTE';
  return tieneCuentas ? 'AL_DIA' : 'SIN_CUENTAS';
}

const diaDe = (f) => Math.floor(new Date(f).getTime() / DIA_MS);

/**
 * Fila por cliente: fee mensual (sin reembolsos), fees por arrancar, generado
 * y cobrado del mes (cuentas emitidas en el mes), saldo, vencido, próximo
 * cobro, último pago y estado. Montos consolidados en GTQ.
 */
export function armarPagos({ clientes, cuotas, fees, ahora, tipoCambio }) {
  const hoy = diaDe(ahora);
  const mes = new Date(hoy * DIA_MS).toISOString().slice(0, 7);
  const q = (monto, moneda) => aGTQ(monto, moneda, tipoCambio);
  return clientes.map((cli) => {
    const suyas = cuotas.filter((c) => c.clienteId === cli.id);
    const abiertas = suyas.filter((c) => c.estado !== 'PAGADA' && c.saldo > 0).sort((a, b) => diaDe(a.fechaVencimiento) - diaDe(b.fechaVencimiento));
    const vencidas = abiertas.filter((c) => diaDe(c.fechaVencimiento) < hoy);
    const delMes = suyas.filter((c) => c.fechaEmision && new Date(c.fechaEmision).toISOString().slice(0, 7) === mes);
    const susFees = fees.filter((f) => f.clienteId === cli.id && f.estado === 'ACTIVO' && !f.esReembolso);
    const porArrancar = susFees.filter((f) => diaDe(f.fechaInicio) > hoy);
    const cobros = suyas.flatMap((c) => c.cobros.map((k) => ({ ...k, moneda: c.moneda })));
    const ultimo = cobros.sort((a, b) => new Date(b.fecha) - new Date(a.fecha))[0];
    const saldo = redondear(abiertas.reduce((s, c) => s + q(c.saldo, c.moneda), 0));
    const vencido = redondear(vencidas.reduce((s, c) => s + q(c.saldo, c.moneda), 0));
    const pausa = abiertas.some((c) => enPausa(c, ahora));
    const sumar = (lista, campo) => redondear(lista.reduce((s, x) => s + q(x[campo], x.moneda), 0));
    return {
      cliente: { id: cli.id, nombre: cli.nombre, preferenciaFactura: cli.preferenciaFactura },
      fee: sumar(susFees.filter((f) => !porArrancar.includes(f)).map((f) => ({ monto: f.valorTotal, moneda: f.moneda })), 'monto'),
      feePorArrancar: sumar(porArrancar.map((f) => ({ monto: f.valorTotal, moneda: f.moneda })), 'monto'),
      generadoMes: sumar(delMes, 'monto'),
      cobradoMes: sumar(delMes, 'cobrado'),
      saldo, vencido,
      cuentasAbiertas: abiertas.length,
      proximo: abiertas[0] ? { id: abiertas[0].id, fecha: abiertas[0].fechaVencimiento, saldo: abiertas[0].saldo, moneda: abiertas[0].moneda } : null,
      ultimoPago: ultimo ? { fecha: ultimo.fecha, monto: Number(ultimo.monto), moneda: ultimo.moneda } : null,
      estado: estadoCliente({ pausa, vencido, abonada: abiertas.some((c) => c.cobrado > 0), saldo, tieneCuentas: suyas.length > 0 }),
    };
  }).sort((a, b) => b.vencido - a.vencido || b.saldo - a.saldo || b.fee - a.fee || a.cliente.nombre.localeCompare(b.cliente.nombre, 'es'));
}

export async function cargarPagos(db, { ahora, tipoCambio }) {
  const vivo = { eliminado: false, proyecto: { eliminado: false, cliente: { eliminado: false } } };
  const [clientes, cuotas, fees] = await Promise.all([
    db.cliente.findMany({ where: { eliminado: false, activo: true }, select: { id: true, nombre: true, preferenciaFactura: true } }),
    db.cuotaPago.findMany({ where: vivo, include: { ...INCLUDE_COBROS, proyecto: { select: { clienteId: true } } } }),
    db.proyecto.findMany({
      where: { eliminado: false, tipo: 'RECURRENTE', estado: 'ACTIVO' },
      select: { clienteId: true, valorTotal: true, moneda: true, estado: true, esReembolso: true, fechaInicio: true },
    }),
  ]);
  return armarPagos({
    clientes,
    cuotas: cuotas.map((c) => ({ ...conSaldo(c), clienteId: c.proyecto.clienteId })),
    fees, ahora, tipoCambio,
  });
}
