// Bandeja de pendientes (TORO Backoffice, Fase 2C): lo que el sistema no puede
// decidir solo, por prioridad (F16), y la agenda de 7 días (F17).
//
// Une pendientes() de Inicio (cuentas vencidas, por vencer, facturas por
// emitir) e inbox() de la Bandeja (mensajes por enviar, datos de clientes,
// facturación por confirmar, configuración faltante). Crece en cada fase:
// gastos por aprobar (3A), gastos fijos sin monto (3B), banco y alertas (4).
//
// armarPendientes() es pura (testeable); cargarPendientes() hace las lecturas.

import { cuentasAbiertas, conceptoCuenta } from './mensajes.js';
import { formatoMonto } from './cuentasCobrar.js';
import { DIA_MS } from '../automatizaciones/types.js';
import { enPausa } from './pagos.js';
import { cargarFees, cobrosProximosDeFee } from './fees.js';
import { cicloFinancieroHabilitado } from '../automatizaciones/flags.js';
import { ALERTAS } from './tesoreria.js';

const DETALLE_ALERTA = {
  pago_sin_aprobacion: 'Resolverla aprueba el gasto, lo paga y concilia el movimiento',
  pago_sin_factura: 'Registra la factura del gasto en Cuentas por pagar para darlo por pagado',
  flujo_bajo_minimo: 'Proyección de 8 semanas en Bancos',
};

export const PRIORIDADES = ['alta', 'media', 'baja'];

const CANALES = { CORREO: 'correo', WHATSAPP: 'WhatsApp', WHATSAPP_CORREO: 'WhatsApp + correo', PROVEEDOR: 'proveedor' };

// Día de calendario de una fecha guardada (su fecha UTC; ver services/mensajes.js)
// y de «hoy» en Guatemala, como enteros comparables.
const diaDe = (fecha) => Math.floor(new Date(fecha).getTime() / DIA_MS);
const diaDeHoy = (ahoraGT) => Math.floor(ahoraGT.getTime() / DIA_MS);
const claveMes = (dia) => new Date(dia * DIA_MS).toISOString().slice(0, 7);

/** cuando() del Backoffice: n = días hasta la fecha (negativo = pasada). */
export function cuando(n) {
  if (n === 0) return 'hoy';
  if (n === 1) return 'mañana';
  if (n === -1) return 'ayer';
  return n < 0 ? `hace ${-n} d` : `en ${n} d`;
}

/** «Ana, Beto, Café y 2 más» (lista() del Backoffice, 3 nombres). */
export function lista(nombres, n = 3) {
  return nombres.slice(0, n).join(', ') + (nombres.length > n ? ` y ${nombres.length - n} más` : '');
}

const resumenCuenta = (c) => ({
  id: c.id, concepto: c.concepto, saldo: c.saldo, moneda: c.moneda, fechaVencimiento: c.fechaVencimiento,
  cliente: { id: c.cliente.id, nombre: c.cliente.nombre },
});
// «Pausar» (Fase 2D): el cliente tiene alguna cuenta vencida hace > 30 días
const pausadosDe = (cuentas, ahora) => new Set(cuentas.filter((c) => enPausa(c, ahora)).map((c) => c.cliente.id));

/**
 * Lista priorizada. Cada ítem: { id, prioridad, tipo, titulo, detalle,
 * accion: { tipo, etiqueta, capacidad, a? }, cuenta? | mensaje? | clienteId? }.
 * El orden dentro de cada prioridad es el del Backoffice.
 */
export function armarPendientes({
  cuentas = [], porEmitir = [], gastosPorAprobar = [], fijosSinMonto = [], mensajes = [], clientesConNota = [], clientesPorConfirmar = [],
  alertas = [], movimientos = [],
  depositoCompleto = true, tipoCambioConfigurado = true, ahora,
}) {
  const hoy = diaDeHoy(ahora);
  const items = [];
  const pausados = pausadosDe(cuentas, ahora);
  const cobrar = { tipo: 'cobro', etiqueta: 'Registrar cobro', capacidad: 'cobrar' };
  const dias = (c) => diaDe(c.fechaVencimiento) - hoy; // days(f.vence)
  const porVencimiento = (a, b) => diaDe(a.fechaVencimiento) - diaDe(b.fechaVencimiento);

  // Alta: vencidas, de la más antigua a la más reciente
  for (const c of cuentas.filter((x) => dias(x) < 0).sort(porVencimiento)) {
    items.push({
      id: `vencida:${c.id}`, prioridad: 'alta', tipo: 'Cobro',
      titulo: `Cobrar ${formatoMonto(c.saldo, c.moneda)} a ${c.cliente.nombre}`,
      detalle: `Cuenta N.º ${c.id} · venció ${cuando(dias(c))} · ${c.concepto}`,
      accion: cobrar, cuenta: resumenCuenta(c), pausa: pausados.has(c.cliente.id),
    });
  }
  // Vencen hoy o en ≤ 3 días: alta hasta mañana, media después
  for (const c of cuentas.filter((x) => dias(x) >= 0 && dias(x) <= 3).sort(porVencimiento)) {
    items.push({
      id: `porVencer:${c.id}`, prioridad: dias(c) <= 1 ? 'alta' : 'media', tipo: 'Cobro',
      titulo: `${c.cliente.nombre} paga ${formatoMonto(c.saldo, c.moneda)} ${cuando(dias(c))}`,
      detalle: `Cuenta N.º ${c.id} · ${c.concepto}`,
      accion: cobrar, cuenta: resumenCuenta(c), pausa: pausados.has(c.cliente.id),
    });
  }
  // Alta: alertas de tesorería abiertas (Fase 4), de la más antigua a la más reciente
  for (const a of alertas) {
    items.push({
      id: `alerta:${a.id}`, prioridad: 'alta', tipo: 'Banco',
      titulo: a.mensaje, detalle: DETALLE_ALERTA[a.tipo] || 'Alerta de tesorería',
      accion: { tipo: 'ir', etiqueta: 'Resolver', capacidad: ALERTAS[a.tipo] || 'config', a: '/bancos' },
    });
  }
  // Media: movimientos del banco que la conciliación no pudo cerrar sola
  for (const m of movimientos) {
    const ingreso = Number(m.monto) > 0;
    const monto = formatoMonto(Math.abs(Number(m.monto)), m.cuenta?.moneda);
    items.push({
      id: `movimiento:${m.id}`, prioridad: 'media', tipo: 'Banco',
      titulo: m.estado === 'SUGERIDO'
        ? `Confirma con qué cuenta concilia el ingreso de ${monto}`
        : `Clasifica ${ingreso ? 'el ingreso' : 'la salida'} de ${monto} del banco`,
      detalle: `Movimiento N.º ${m.id} · ${m.descripcion}`,
      accion: { tipo: 'ir', etiqueta: m.estado === 'SUGERIDO' ? 'Confirmar' : 'Clasificar', capacidad: ingreso ? 'cobrar' : 'pagar', a: '/bancos' },
    });
  }
  // Media: facturas por emitir del mes (con factura, sin emitir, emitida ≤ hoy)
  const mes = claveMes(hoy);
  for (const c of porEmitir) {
    const emision = diaDe(c.fechaEmision);
    if (c.sinFactura || c.facturaEmitida || c.numeroFactura || emision > hoy || claveMes(emision) !== mes) continue;
    items.push({
      id: `factura:${c.id}`, prioridad: 'media', tipo: 'Factura',
      titulo: `Emitir factura de ${c.cliente.nombre}`,
      detalle: `Cuenta N.º ${c.id} · ${formatoMonto(c.monto, c.moneda)} · se emite en VentamaticFEL`,
      accion: { tipo: 'facturaEmitida', etiqueta: 'Marcar factura emitida', capacidad: 'cobrar' },
      cuenta: { id: c.id, concepto: c.concepto, cliente: c.cliente },
    });
  }
  // Media: gastos por aprobar (Fase 3A), del más antiguo al más reciente
  for (const g of gastosPorAprobar) {
    const proveedor = g.colaborador?.nombre || 'proveedor';
    items.push({
      id: `gasto:${g.id}`, prioridad: 'media', tipo: 'Gasto',
      titulo: `Aprobar ${formatoMonto(g.monto, g.moneda)} a ${proveedor}`,
      detalle: `Gasto N.º ${g.id} · ${g.descripcion}${g.numeroFactura ? '' : ' · sin factura'}`,
      accion: { tipo: 'ir', etiqueta: 'Revisar', capacidad: 'aprobar', a: '/aprobaciones' },
    });
  }
  // Baja: lo que viene de la Bandeja del Backoffice
  for (const m of mensajes) {
    items.push({
      id: `mensaje:${m.id}`, prioridad: 'baja', tipo: m.canal === 'PROVEEDOR' ? 'Proveedor' : 'Mensaje',
      titulo: `Para ${m.para} (${CANALES[m.canal] || m.canal}): ${m.texto}`,
      detalle: m.etapa && /^-?\d+$/.test(m.etapa) ? `Recordatorio · etapa ${Number(m.etapa) > 0 ? '+' : ''}${m.etapa}` : 'Mensaje preparado',
      accion: { tipo: 'mensaje', etiqueta: 'Copiar y marcar enviado', capacidad: m.canal === 'PROVEEDOR' ? 'pagar' : 'cobrar' },
      mensaje: m,
    });
  }
  for (const c of clientesConNota) {
    items.push({
      id: `nota:${c.id}`, prioridad: 'baja', tipo: 'Dato',
      titulo: `${c.nombre}: ${c.notaPendiente.trim()}`, detalle: 'Dato por aclarar del cliente',
      accion: { tipo: 'notaResuelta', etiqueta: 'Resuelto', capacidad: 'config' }, clienteId: c.id,
    });
  }
  if (clientesPorConfirmar.length) {
    items.push({
      id: 'porConfirmar', prioridad: 'baja', tipo: 'Factura',
      titulo: `Define si llevan factura: ${lista(clientesPorConfirmar.map((c) => c.nombre))}`,
      detalle: `${clientesPorConfirmar.length} ${clientesPorConfirmar.length === 1 ? 'cliente' : 'clientes'} con facturación «Por confirmar»`,
      accion: { tipo: 'ir', etiqueta: 'Ver clientes', capacidad: 'config', a: '/clientes' },
    });
  }
  // Gastos fijos sin monto (Fase 3B): no generan su cuenta del mes hasta tenerlo
  if (fijosSinMonto.length) {
    items.push({
      id: 'fijosSinMonto', prioridad: 'baja', tipo: 'Gasto',
      titulo: `Faltan montos de gastos fijos: ${lista(fijosSinMonto.map((f) => f.nombre))}`,
      detalle: 'Sin monto no se genera su cuenta por pagar del mes',
      accion: { tipo: 'ir', etiqueta: 'Completar', capacidad: 'config', a: '/gastos-fijos' },
    });
  }
  if (!depositoCompleto) {
    items.push({
      id: 'deposito', prioridad: 'baja', tipo: 'Configuración',
      titulo: 'Completa los datos para depositar de la imagen de cobro',
      detalle: 'Banco, número de cuenta y a nombre de quién, en Configuración → Finanzas',
      accion: { tipo: 'ir', etiqueta: 'Configurar', capacidad: 'config', a: '/configuracion' },
    });
  }
  if (!tipoCambioConfigurado) {
    items.push({
      id: 'tipoCambio', prioridad: 'baja', tipo: 'Configuración',
      titulo: 'Configura el tipo de cambio del dólar',
      detalle: 'Hoy los montos en dólares se convierten con 7.80 de respaldo',
      accion: { tipo: 'ir', etiqueta: 'Configurar', capacidad: 'config', a: '/configuracion' },
    });
  }
  return items;
}

/**
 * Agenda de 7 días (F17): vencimientos con saldo, emisiones futuras y fees que
 * se generan (`fees` = [{ fee, fecha }] ya calculados por services/fees.js).
 */
export function armarAgenda({ cuentas = [], emisiones = [], fees = [], ahora, dias = 7 }) {
  const hoy = diaDeHoy(ahora);
  const agenda = [];
  for (const c of cuentas) {
    const n = diaDe(c.fechaVencimiento) - hoy;
    if (n < 0 || n > dias) continue;
    agenda.push({ id: `vence:${c.id}`, fecha: c.fechaVencimiento, titulo: `Vence ${c.cliente.nombre}`, detalle: c.concepto, monto: c.saldo, moneda: c.moneda, cuentaId: c.id });
  }
  for (const c of emisiones) {
    const n = diaDe(c.fechaEmision) - hoy;
    if (n <= 0 || n > dias) continue;
    agenda.push({ id: `emision:${c.id}`, fecha: c.fechaEmision, titulo: c.cliente.nombre, detalle: c.concepto, monto: Number(c.monto), moneda: c.moneda, cuentaId: c.id });
  }
  for (const { fee, fecha } of fees) {
    agenda.push({
      id: `fee:${fee.id}:${new Date(fecha).toISOString().slice(0, 10)}`, fecha,
      titulo: `Se genera el fee de ${fee.cliente.nombre}`, detalle: fee.nombre,
      monto: Number(fee.valorTotal), moneda: fee.moneda, clienteId: fee.cliente.id,
    });
  }
  return agenda.sort((a, b) => diaDe(a.fecha) - diaDe(b.fecha));
}

const SELECT_CUOTA_CLIENTE = { proyecto: { select: { nombre: true, cliente: { select: { id: true, nombre: true } } } } };
const conCliente = (c) => ({ ...c, monto: Number(c.monto), concepto: conceptoCuenta(c), cliente: c.proyecto.cliente });

/**
 * Lecturas de la Bandeja. `finanzas` = obtenerFinanzas() (datos de depósito);
 * `tipoCambioConfigurado` = existe la clave en Configuracion.
 */
export async function cargarPendientes(db, { ahora, finanzas, tipoCambioConfigurado }) {
  const hoy = diaDeHoy(ahora);
  const inicioMes = new Date(`${claveMes(hoy)}-01T00:00:00Z`);
  const manana = new Date((hoy + 1) * DIA_MS);
  const enOcho = new Date((hoy + 8) * DIA_MS);
  const vivas = { eliminado: false, proyecto: { eliminado: false, cliente: { eliminado: false } } };

  const [cuentas, porEmitir, emisiones, gastosPorAprobar, fijosSinMonto, mensajes, clientesConNota, clientesPorConfirmar, fees, alertas, movimientos] = await Promise.all([
    cuentasAbiertas(db),
    db.cuotaPago.findMany({
      where: { ...vivas, sinFactura: false, facturaEmitida: false, fechaEmision: { gte: inicioMes, lt: manana } },
      orderBy: { fechaEmision: 'asc' }, include: SELECT_CUOTA_CLIENTE,
    }),
    db.cuotaPago.findMany({
      where: { ...vivas, fechaEmision: { gte: manana, lt: enOcho } },
      orderBy: { fechaEmision: 'asc' }, include: SELECT_CUOTA_CLIENTE,
    }),
    db.costo.findMany({
      where: { eliminado: false, estadoPago: 'POR_APROBAR' }, orderBy: [{ fecha: 'asc' }, { id: 'asc' }],
      select: { id: true, descripcion: true, monto: true, moneda: true, numeroFactura: true, colaborador: { select: { nombre: true } } },
    }),
    db.gastoFijo.findMany({
      where: { eliminado: false, activo: true, monto: { lte: 0 } }, select: { id: true, nombre: true }, orderBy: { nombre: 'asc' },
    }),
    db.mensajePreparado.findMany({
      where: { eliminado: false, enviadoEn: null }, orderBy: [{ creadoEn: 'asc' }, { id: 'asc' }],
      include: { cliente: { select: { id: true, nombre: true, contacto: true, email: true, telefono: true } } },
    }),
    db.cliente.findMany({
      where: { eliminado: false, notaResuelta: false, notaPendiente: { not: null } },
      select: { id: true, nombre: true, notaPendiente: true }, orderBy: { nombre: 'asc' },
    }),
    db.cliente.findMany({
      where: { eliminado: false, activo: true, preferenciaFactura: 'POR_CONFIRMAR' },
      select: { id: true, nombre: true }, orderBy: { nombre: 'asc' },
    }),
    // Con el ciclo apagado los fees salen de las cuotas pregeneradas (ya están en emisiones)
    cicloFinancieroHabilitado() ? cargarFees(db, { soloActivos: true }) : [],
    db.alerta.findMany({ where: { persistente: true, resuelta: false }, orderBy: [{ fechaCreacion: 'asc' }, { id: 'asc' }] }),
    db.movimientoBancario.findMany({
      where: { eliminado: false, estado: { in: ['SUGERIDO', 'SIN_COINCIDENCIA'] } },
      include: { cuenta: { select: { moneda: true } } }, orderBy: [{ fecha: 'asc' }, { id: 'asc' }],
    }),
  ]);
  const d = finanzas?.deposito || {};
  const datos = {
    cuentas,
    porEmitir: porEmitir.map(conCliente),
    gastosPorAprobar,
    fijosSinMonto,
    alertas,
    movimientos,
    mensajes,
    clientesConNota: clientesConNota.filter((c) => c.notaPendiente.trim()),
    clientesPorConfirmar,
    depositoCompleto: !!(d.banco && d.numeroCuenta && d.aNombreDe),
    tipoCambioConfigurado,
    ahora,
  };
  return {
    items: armarPendientes(datos),
    agenda: armarAgenda({
      cuentas, emisiones: emisiones.map(conCliente), ahora,
      fees: fees.flatMap((fee) => cobrosProximosDeFee(fee, { ahora, periodosVivos: fee.periodosVivos }).map((fecha) => ({ fee, fecha }))),
    }),
  };
}
