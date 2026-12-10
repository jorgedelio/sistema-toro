import { Router } from 'express';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { softDelete } from '../utils/softDelete.js';
import { num, fecha, fechaONull } from '../utils/filtros.js';
import { generarCuotasRecurrentes } from '../services/recurrentes.js';
import { metadatos } from './facturas.js';
import { emitirEvento } from '../automatizaciones/index.js';
import { logDesdeReq } from '../services/log.js';
import { requiereCapacidad, exigirCapacidad } from '../permisos/capacidades.js';
import {
  INCLUDE_COBROS, conSaldo, registrarCobro, anularCobro, cobrarSaldo, deshacerCobros,
  alternarIva, alternarFacturaEmitida, cambioDeMonto, estadoTrasMonto, formatoMonto,
} from '../services/cuentasCobrar.js';
import { fechaVencimiento, r2 } from '../services/fiscal.js';
import { obtenerFinanzas } from '../services/config.js';
import { ahoraGT, aReal } from '../automatizaciones/types.js';

const r = Router();

const nombreCuota = (c) => `${c?.numeroFactura ? `Factura ${c.numeroFactura}` : `Factura #${c?.numero ?? '?'}`}${c?.proyecto?.nombre ? ` — ${c.proyecto.nombre}` : ''}`;

// Estado derivado: ENVIADA y PAGADA se almacenan; VENCIDA = PENDIENTE con fecha vencida.
const estadoDerivado = (c, hoy) => (c.estado === 'PAGADA' ? 'PAGADA'
  : c.estado === 'ENVIADA' ? 'ENVIADA'
    : new Date(c.fechaVencimiento) < hoy ? 'VENCIDA' : 'PENDIENTE');

// Una cuota para el cliente: saldo derivado de sus cobros y solo los
// metadatos de los archivos (índice + nombre), nunca el contenido.
function serializar(c, hoy = new Date()) {
  const archivosFactura = metadatos(c.archivoFactura);
  const archivosComprobante = metadatos(c.archivoComprobante);
  const { archivoFactura, archivoComprobante, ...resto } = conSaldo(c);
  return {
    ...resto,
    estadoDerivado: estadoDerivado(c, hoy),
    archivosFactura,
    archivosComprobante,
    tieneFactura: archivosFactura.length > 0,
    tieneComprobante: archivosComprobante.length > 0,
  };
}

const INCLUDE_CUOTA = { proyecto: { include: { cliente: true } }, ...INCLUDE_COBROS };

// Calendario de facturas: cuotas de proyectos + mensualidades recurrentes autogeneradas.
r.get('/', ah(async (req, res) => {
  await generarCuotasRecurrentes();
  // Excluye también las cuotas de proyectos enviados a la papelera
  const where = { proyecto: { eliminado: false } };
  if (req.query.proyectoId) where.proyectoId = Number(req.query.proyectoId);
  if (req.query.clienteId) where.proyecto.clienteId = Number(req.query.clienteId);
  if (req.query.desde || req.query.hasta) {
    where.fechaVencimiento = {};
    if (req.query.desde) where.fechaVencimiento.gte = new Date(req.query.desde);
    if (req.query.hasta) where.fechaVencimiento.lte = new Date(req.query.hasta);
  }
  const cuotas = await prisma.cuotaPago.findMany({ where, orderBy: { fechaVencimiento: 'asc' }, include: INCLUDE_CUOTA });
  const hoy = new Date();
  res.json(cuotas.map((c) => serializar(c, hoy)));
}));

// Una sola cuota con sus metadatos de archivos y estado derivado (para el modal
// de edición compartido entre Facturas y el detalle de Proyecto).
r.get('/:id', ah(async (req, res) => {
  const c = await prisma.cuotaPago.findFirst({ where: { id: Number(req.params.id), eliminado: false }, include: INCLUDE_CUOTA });
  if (!c) return res.status(404).json({ error: 'Factura no encontrada' });
  res.json(serializar(c));
}))

r.post('/', requiereCapacidad('crear'), ah(async (req, res) => {
  const { proyectoId, descripcion, monto, moneda, fechaVencimiento: vence, masIva, reembolso } = req.body;
  const proyecto = await prisma.proyecto.findFirst({ where: { id: num(proyectoId), eliminado: false }, include: { cliente: true } });
  if (!proyecto) return res.status(400).json({ error: 'Elige un proyecto válido' });
  const m = r2(Number(monto));
  if (!Number.isFinite(m) || m < 0) return res.status(400).json({ error: 'Monto inválido.' });
  const ultima = await prisma.cuotaPago.findFirst({
    where: { proyectoId: proyecto.id },
    orderBy: { numero: 'desc' },
  });
  // Cliente «No» ⇒ la cuenta nace sin factura (y sin IVA), como en el Backoffice.
  const sinFactura = proyecto.cliente?.preferenciaFactura === 'NO';
  const conIva = !!masIva && !sinFactura;
  // Emisión = hoy (medianoche GT); sin vencimiento explícito se usa el crédito
  // del cliente (0 = contado) o el de Configuración → Finanzas.
  const hoyGT = ahoraGT();
  const emision = aReal(new Date(Date.UTC(hoyGT.getUTCFullYear(), hoyGT.getUTCMonth(), hoyGT.getUTCDate())));
  let vencimiento = fecha(vence);
  if (!vencimiento) {
    const { diasCreditoDefault } = await obtenerFinanzas();
    vencimiento = fechaVencimiento(emision, proyecto.cliente?.diasCredito, diasCreditoDefault);
  }
  const cuota = await prisma.cuotaPago.create({
    data: {
      proyectoId: proyecto.id,
      numero: (ultima?.numero || 0) + 1,
      descripcion,
      monto: conIva ? r2(m * 1.12) : m,
      base: conIva ? m : null,
      masIva: conIva,
      moneda: moneda || proyecto.moneda,
      fechaVencimiento: vencimiento,
      fechaEmision: emision,
      sinFactura,
      origen: 'MANUAL',
      reembolso: !!reembolso,
    },
  });
  logDesdeReq(req, { accion: 'CREAR', entidadTipo: 'FACTURA', entidadId: cuota.id, entidadNombre: nombreCuota({ ...cuota, proyecto }) });
  res.status(201).json(cuota);
}));

// Normaliza el estado pedido por la UI: VENCIDA no se almacena (es PENDIENTE).
const ESTADOS_VALIDOS = ['PENDIENTE', 'ENVIADA', 'PAGADA', 'VENCIDA'];
const almacenable = (estado) => (estado === 'VENCIDA' ? 'PENDIENTE' : estado);

// Cambio de estado con cobros: entrar a PAGADA = cobrar el saldo; salir de
// PAGADA = anular los cobros. Entre PENDIENTE y ENVIADA no toca los cobros.
async function aplicarEstado(req, id, antes, estado, { fechaPago, forma, referencia } = {}) {
  const pasaAPagada = estado === 'PAGADA' && antes.estado !== 'PAGADA';
  const saleDePagada = estado !== 'PAGADA' && antes.estado === 'PAGADA';
  if (pasaAPagada || saleDePagada) exigirCapacidad(req.usuario, 'cobrar');
  if (pasaAPagada) {
    const { saldada } = await cobrarSaldo(prisma, { cuotaId: id, fecha: fechaPago, forma, referencia, usuario: req.usuario });
    if (saldada) emitirEvento('cuota.pagada', { cuotaId: id });
    logDesdeReq(req, { accion: 'MARCAR_PAGADA', entidadTipo: 'FACTURA', entidadId: id, entidadNombre: nombreCuota(antes) });
  } else if (saleDePagada) {
    await deshacerCobros(prisma, { cuotaId: id, estado, usuario: req.usuario });
    logDesdeReq(req, { accion: 'DESHACER_PAGO', entidadTipo: 'FACTURA', entidadId: id, entidadNombre: nombreCuota(antes) });
  } else if (estado !== antes.estado) {
    await prisma.cuotaPago.update({ where: { id }, data: { estado } });
    return true;
  }
  return false;
}

r.put('/:id', ah(async (req, res) => {
  const { descripcion, monto, base, moneda, fechaVencimiento, fechaEnvio, fechaEmision, fechaPago, estado,
    numeroFactura, sinFactura, reembolso } = req.body;
  const id = Number(req.params.id);
  const antes = await prisma.cuotaPago.findFirst({ where: { id, eliminado: false }, include: { proyecto: { select: { nombre: true } }, ...INCLUDE_COBROS } });
  if (!antes) return res.status(404).json({ error: 'Factura no encontrada' });
  if (estado !== undefined && !ESTADOS_VALIDOS.includes(estado)) return res.status(400).json({ error: `Estado inválido: ${estado}` });

  const data = {
    descripcion,
    moneda,
    fechaVencimiento: fecha(fechaVencimiento),
    fechaEnvio: fechaEnvio !== undefined ? fechaONull(fechaEnvio) : undefined,
    fechaEmision: fechaEmision !== undefined ? fechaONull(fechaEmision) : undefined,
    numeroFactura: numeroFactura !== undefined ? numeroFactura || null : undefined,
    reembolso: reembolso !== undefined ? !!reembolso : undefined,
    ...cambioDeMonto(antes, { monto, base }),
  };
  if (sinFactura !== undefined && !!sinFactura !== antes.sinFactura) {
    exigirCapacidad(req.usuario, 'cobrar');
    if (sinFactura && antes.masIva) return res.status(400).json({ error: 'Quita primero el IVA agregado: una cuenta sin factura no lleva IVA.' });
    if (sinFactura && antes.facturaEmitida) return res.status(400).json({ error: 'Esta cuenta ya tiene factura emitida.' });
    data.sinFactura = !!sinFactura;
  }
  // Con el estado sin cambiar, se puede corregir la fecha de pago de una pagada.
  if (antes.estado === 'PAGADA' && (estado === undefined || estado === 'PAGADA') && fechaPago) data.fechaPago = fechaONull(fechaPago);

  await prisma.cuotaPago.update({ where: { id }, data });
  // Un cambio de monto puede saldar o reabrir la cuenta.
  const tras = await prisma.cuotaPago.findFirst({ where: { id }, include: INCLUDE_COBROS });
  const sincronizado = estadoTrasMonto(tras);
  if (sincronizado.estado) await prisma.cuotaPago.update({ where: { id }, data: sincronizado });

  const nuevoEstado = estado !== undefined ? almacenable(estado) : undefined;
  const actual = sincronizado.estado ? { ...tras, ...sincronizado } : tras;
  let soloEdicion = true;
  if (nuevoEstado && nuevoEstado !== actual.estado) {
    await aplicarEstado(req, id, { ...actual, proyecto: antes.proyecto }, nuevoEstado, { fechaPago });
    soloEdicion = false;
  }
  if (soloEdicion) logDesdeReq(req, { accion: 'EDITAR', entidadTipo: 'FACTURA', entidadId: id, entidadNombre: nombreCuota(antes) });
  const cuota = await prisma.cuotaPago.findFirst({ where: { id }, include: INCLUDE_CUOTA });
  res.json(serializar(cuota));
}));

// La subida/descarga/eliminación de archivos vive en routes/facturas.js (Cloudflare R2)

// ── Cobros (cuentas por cobrar) ──

// Registrar un cobro total o parcial: 0.01 ≤ monto ≤ saldo.
r.post('/:id/cobros', requiereCapacidad('cobrar'), ah(async (req, res) => {
  const id = Number(req.params.id);
  const { monto, fecha: fechaCobro, forma, referencia } = req.body;
  if (!forma) return res.status(400).json({ error: 'Elige la forma de cobro' });
  const { cuota, cobro, saldada } = await registrarCobro(prisma, { cuotaId: id, monto, fecha: fechaCobro, forma, referencia, usuario: req.usuario });
  if (saldada) emitirEvento('cuota.pagada', { cuotaId: id });
  const conProyecto = await prisma.cuotaPago.findFirst({ where: { id }, include: INCLUDE_CUOTA });
  logDesdeReq(req, {
    accion: 'REGISTRAR_COBRO', entidadTipo: 'FACTURA', entidadId: id, entidadNombre: nombreCuota(conProyecto),
    valorDespues: { cobro: formatoMonto(cobro.monto, cuota.moneda), forma: cobro.forma, saldo: formatoMonto(cuota.saldo, cuota.moneda) },
  });
  res.status(201).json(serializar(conProyecto));
}));

// Anular un cobro (soft delete). Si la cuenta estaba pagada, se reabre.
r.delete('/:id/cobros/:cobroId', requiereCapacidad('cobrar'), ah(async (req, res) => {
  const id = Number(req.params.id);
  const existe = await prisma.cobroCuota.findFirst({ where: { id: Number(req.params.cobroId), cuotaId: id, eliminado: false } });
  if (!existe) return res.status(404).json({ error: 'Cobro no encontrado' });
  const { cobro, cuota } = await anularCobro(prisma, { cobroId: existe.id, usuario: req.usuario });
  const conProyecto = await prisma.cuotaPago.findFirst({ where: { id }, include: INCLUDE_CUOTA });
  logDesdeReq(req, {
    accion: 'ANULAR_COBRO', entidadTipo: 'FACTURA', entidadId: id, entidadNombre: nombreCuota(conProyecto),
    valorAntes: { cobro: formatoMonto(cobro.monto, cuota.moneda), forma: cobro.forma },
  });
  res.json(serializar(conProyecto));
}));

// «+ IVA 12 %» / quitar el IVA (rechazos del Backoffice).
r.post('/:id/iva', requiereCapacidad('cobrar'), ah(async (req, res) => {
  const id = Number(req.params.id);
  const { mensaje } = await alternarIva(prisma, { cuotaId: id });
  const cuota = await prisma.cuotaPago.findFirst({ where: { id }, include: INCLUDE_CUOTA });
  logDesdeReq(req, { accion: 'EDITAR', entidadTipo: 'FACTURA', entidadId: id, entidadNombre: nombreCuota(cuota), valorDespues: { iva: mensaje } });
  res.json({ ...serializar(cuota), mensaje });
}));

// Factura emitida (FEL) sí/no; opcionalmente guarda serie/número.
r.post('/:id/factura-emitida', requiereCapacidad('cobrar'), ah(async (req, res) => {
  const id = Number(req.params.id);
  const { mensaje } = await alternarFacturaEmitida(prisma, { cuotaId: id, numeroFactura: req.body.numeroFactura });
  const cuota = await prisma.cuotaPago.findFirst({ where: { id }, include: INCLUDE_CUOTA });
  logDesdeReq(req, { accion: 'EDITAR', entidadTipo: 'FACTURA', entidadId: id, entidadNombre: nombreCuota(cuota), valorDespues: { factura: mensaje } });
  res.json({ ...serializar(cuota), mensaje });
}));

// Marcar pagada = cobrar el saldo completo; revertir = anular los cobros.
r.post('/:id/pagar', requiereCapacidad('cobrar'), ah(async (req, res) => {
  const id = Number(req.params.id);
  const antes = await prisma.cuotaPago.findFirst({ where: { id, eliminado: false }, include: { proyecto: { select: { nombre: true } } } });
  if (!antes) return res.status(404).json({ error: 'Factura no encontrada' });
  const { saldada } = await cobrarSaldo(prisma, {
    cuotaId: id, fecha: req.body.fechaPago, forma: req.body.forma, referencia: req.body.referencia, usuario: req.usuario,
  });
  // Antes esto pisaba numeroFactura con null si no venía; ahora solo lo escribe si viene.
  if (req.body.numeroFactura !== undefined) await prisma.cuotaPago.update({ where: { id }, data: { numeroFactura: req.body.numeroFactura || null } });
  if (saldada) emitirEvento('cuota.pagada', { cuotaId: id });
  logDesdeReq(req, { accion: 'MARCAR_PAGADA', entidadTipo: 'FACTURA', entidadId: id, entidadNombre: nombreCuota(antes) });
  const cuota = await prisma.cuotaPago.findFirst({ where: { id }, include: INCLUDE_CUOTA });
  res.json(serializar(cuota));
}));

r.post('/:id/despagar', requiereCapacidad('cobrar'), ah(async (req, res) => {
  const id = Number(req.params.id);
  const antes = await prisma.cuotaPago.findFirst({ where: { id, eliminado: false }, include: { proyecto: { select: { nombre: true } } } });
  if (!antes) return res.status(404).json({ error: 'Factura no encontrada' });
  await deshacerCobros(prisma, { cuotaId: id, usuario: req.usuario });
  logDesdeReq(req, { accion: 'DESHACER_PAGO', entidadTipo: 'FACTURA', entidadId: id, entidadNombre: nombreCuota(antes) });
  const cuota = await prisma.cuotaPago.findFirst({ where: { id }, include: INCLUDE_CUOTA });
  res.json(serializar(cuota));
}));

// Cambio de estado libre desde el dropdown inline (estilo Notion).
r.patch('/:id/estado', ah(async (req, res) => {
  const { estado } = req.body;
  if (!ESTADOS_VALIDOS.includes(estado)) {
    return res.status(400).json({ error: `Estado inválido: ${estado}` });
  }
  const id = Number(req.params.id);
  const antes = await prisma.cuotaPago.findFirst({ where: { id, eliminado: false }, include: { proyecto: { select: { nombre: true } } } });
  if (!antes) return res.status(404).json({ error: 'Factura no encontrada' });
  const editado = await aplicarEstado(req, id, antes, almacenable(estado));
  if (editado) logDesdeReq(req, { accion: 'EDITAR', entidadTipo: 'FACTURA', entidadId: id, entidadNombre: nombreCuota(antes) });
  const cuota = await prisma.cuotaPago.findFirst({ where: { id }, include: INCLUDE_CUOTA });
  res.json(serializar(cuota));
}));

r.delete('/:id', ah(async (req, res) => {
  const antes = await prisma.cuotaPago.findUnique({ where: { id: Number(req.params.id) }, include: { proyecto: { select: { nombre: true } } } });
  await softDelete('cuotaPago', req.params.id, req.usuario);
  logDesdeReq(req, { accion: 'ELIMINAR', entidadTipo: 'FACTURA', entidadId: Number(req.params.id), entidadNombre: antes ? nombreCuota(antes) : null });
  res.json({ ok: true });
}));

export default r;
