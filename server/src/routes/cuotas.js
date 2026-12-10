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

const r = Router();

const nombreCuota = (c) => `${c?.numeroFactura ? `Factura ${c.numeroFactura}` : `Factura #${c?.numero ?? '?'}`}${c?.proyecto?.nombre ? ` — ${c.proyecto.nombre}` : ''}`;

// Calendario de facturas: cuotas de proyectos + mensualidades recurrentes autogeneradas.
// El estado "VENCIDA" se deriva: PENDIENTE con fecha de vencimiento pasada.
r.get('/', ah(async (req, res) => {
  await generarCuotasRecurrentes();
  // Excluye también las cuotas de proyectos enviados a la papelera
  const where = { proyecto: { eliminado: false } };
  if (req.query.proyectoId) where.proyectoId = Number(req.query.proyectoId);
  if (req.query.desde || req.query.hasta) {
    where.fechaVencimiento = {};
    if (req.query.desde) where.fechaVencimiento.gte = new Date(req.query.desde);
    if (req.query.hasta) where.fechaVencimiento.lte = new Date(req.query.hasta);
  }
  const cuotas = await prisma.cuotaPago.findMany({
    where,
    orderBy: { fechaVencimiento: 'asc' },
    include: { proyecto: { include: { cliente: true } } },
  });
  const hoy = new Date();
  res.json(cuotas.map((c) => {
    // Se exponen solo los metadatos de los archivos (índice + nombre), nunca el contenido
    const archivosFactura = metadatos(c.archivoFactura);
    const archivosComprobante = metadatos(c.archivoComprobante);
    const { archivoFactura, archivoComprobante, ...resto } = c;
    return {
      ...resto,
      // ENVIADA y PAGADA se almacenan; VENCIDA se deriva de PENDIENTE con fecha vencida.
      estadoDerivado: c.estado === 'PAGADA' ? 'PAGADA'
        : c.estado === 'ENVIADA' ? 'ENVIADA'
          : new Date(c.fechaVencimiento) < hoy ? 'VENCIDA' : 'PENDIENTE',
      archivosFactura,
      archivosComprobante,
      tieneFactura: archivosFactura.length > 0,
      tieneComprobante: archivosComprobante.length > 0,
    };
  }));
}));

// Una sola cuota con sus metadatos de archivos y estado derivado (para el modal
// de edición compartido entre Facturas y el detalle de Proyecto).
r.get('/:id', ah(async (req, res) => {
  const c = await prisma.cuotaPago.findUnique({
    where: { id: Number(req.params.id) },
    include: { proyecto: { include: { cliente: true } } },
  });
  if (!c) return res.status(404).json({ error: 'Factura no encontrada' });
  const archivosFactura = metadatos(c.archivoFactura);
  const archivosComprobante = metadatos(c.archivoComprobante);
  const { archivoFactura, archivoComprobante, ...resto } = c;
  const hoy = new Date();
  res.json({
    ...resto,
    estadoDerivado: c.estado === 'PAGADA' ? 'PAGADA'
      : c.estado === 'ENVIADA' ? 'ENVIADA'
        : new Date(c.fechaVencimiento) < hoy ? 'VENCIDA' : 'PENDIENTE',
    archivosFactura,
    archivosComprobante,
    tieneFactura: archivosFactura.length > 0,
    tieneComprobante: archivosComprobante.length > 0,
  });
}));

r.post('/', ah(async (req, res) => {
  const { proyectoId, descripcion, monto, moneda, fechaVencimiento } = req.body;
  const ultima = await prisma.cuotaPago.findFirst({
    where: { proyectoId: num(proyectoId) },
    orderBy: { numero: 'desc' },
  });
  const cuota = await prisma.cuotaPago.create({
    data: {
      proyectoId: num(proyectoId),
      numero: (ultima?.numero || 0) + 1,
      descripcion,
      monto: num(monto) ?? 0,
      moneda,
      fechaVencimiento: fecha(fechaVencimiento) || new Date(),
    },
  });
  res.status(201).json(cuota);
}));

r.put('/:id', ah(async (req, res) => {
  const { descripcion, monto, moneda, fechaVencimiento, fechaEnvio, fechaPago, estado, numeroFactura } = req.body;
  const data = {
    descripcion,
    monto: num(monto),
    moneda,
    fechaVencimiento: fecha(fechaVencimiento),
    fechaEnvio: fechaONull(fechaEnvio),
    numeroFactura: numeroFactura !== undefined ? numeroFactura || null : undefined,
  };
  // Estados almacenados: PENDIENTE | ENVIADA | PAGADA. VENCIDA se deriva de la fecha,
  // por lo que se guarda como PENDIENTE.
  if (estado === 'PAGADA') {
    data.estado = 'PAGADA';
    data.fechaPago = fechaONull(fechaPago) || new Date();
  } else if (estado === 'ENVIADA') {
    data.estado = 'ENVIADA';
    data.fechaPago = null;
  } else if (estado === 'PENDIENTE' || estado === 'VENCIDA') {
    data.estado = 'PENDIENTE';
    data.fechaPago = null;
  } else if (fechaPago !== undefined) {
    data.fechaPago = fechaONull(fechaPago);
  }
  const id = Number(req.params.id);
  const antes = await prisma.cuotaPago.findUnique({ where: { id }, include: { proyecto: { select: { nombre: true } } } });
  // Marcar o deshacer un pago es registrar un cobro: exige la capacidad `cobrar`.
  if (data.estado && antes && (data.estado === 'PAGADA') !== (antes.estado === 'PAGADA')) exigirCapacidad(req.usuario, 'cobrar');
  const cuota = await prisma.cuotaPago.update({ where: { id }, data, include: { proyecto: { select: { nombre: true } } } });
  if (cuota.estado === 'PAGADA' && antes?.estado !== 'PAGADA') {
    emitirEvento('cuota.pagada', { cuotaId: id });
    logDesdeReq(req, { accion: 'MARCAR_PAGADA', entidadTipo: 'FACTURA', entidadId: id, entidadNombre: nombreCuota(cuota) });
  } else if (cuota.estado === 'PENDIENTE' && antes?.estado === 'PAGADA') {
    logDesdeReq(req, { accion: 'DESHACER_PAGO', entidadTipo: 'FACTURA', entidadId: id, entidadNombre: nombreCuota(cuota) });
  }
  res.json(cuota);
}));

// La subida/descarga/eliminación de archivos vive en routes/facturas.js (Cloudflare R2)

// Marcar pagada / revertir
r.post('/:id/pagar', requiereCapacidad('cobrar'), ah(async (req, res) => {
  const id = Number(req.params.id);
  const antes = await prisma.cuotaPago.findUnique({ where: { id }, select: { estado: true } });
  const cuota = await prisma.cuotaPago.update({
    where: { id },
    data: {
      estado: 'PAGADA',
      fechaPago: fecha(req.body.fechaPago) || new Date(),
      numeroFactura: req.body.numeroFactura || null,
    },
    include: { proyecto: { select: { nombre: true } } },
  });
  if (antes?.estado !== 'PAGADA') emitirEvento('cuota.pagada', { cuotaId: id });
  logDesdeReq(req, { accion: 'MARCAR_PAGADA', entidadTipo: 'FACTURA', entidadId: id, entidadNombre: nombreCuota(cuota) });
  res.json(cuota);
}));

r.post('/:id/despagar', requiereCapacidad('cobrar'), ah(async (req, res) => {
  const cuota = await prisma.cuotaPago.update({
    where: { id: Number(req.params.id) },
    data: { estado: 'PENDIENTE', fechaPago: null },
    include: { proyecto: { select: { nombre: true } } },
  });
  logDesdeReq(req, { accion: 'DESHACER_PAGO', entidadTipo: 'FACTURA', entidadId: cuota.id, entidadNombre: nombreCuota(cuota) });
  res.json(cuota);
}));

// Cambio de estado libre desde el dropdown inline (estilo Notion).
// Estados aceptados: PENDIENTE | ENVIADA | PAGADA | VENCIDA. VENCIDA no se almacena
// (se deriva de PENDIENTE vencida), por lo que se guarda como PENDIENTE.
const ESTADOS_VALIDOS = ['PENDIENTE', 'ENVIADA', 'PAGADA', 'VENCIDA'];
r.patch('/:id/estado', ah(async (req, res) => {
  const { estado } = req.body;
  if (!ESTADOS_VALIDOS.includes(estado)) {
    return res.status(400).json({ error: `Estado inválido: ${estado}` });
  }
  const almacenado = estado === 'VENCIDA' ? 'PENDIENTE' : estado;
  const data = { estado: almacenado };
  // Al pagar se registra la fecha de pago; al salir de PAGADA se limpia.
  if (almacenado === 'PAGADA') data.fechaPago = new Date();
  else data.fechaPago = null;

  const id = Number(req.params.id);
  const antes = await prisma.cuotaPago.findUnique({ where: { id }, select: { estado: true } });
  if (antes && (almacenado === 'PAGADA') !== (antes.estado === 'PAGADA')) exigirCapacidad(req.usuario, 'cobrar');
  const cuota = await prisma.cuotaPago.update({ where: { id }, data, include: { proyecto: { select: { nombre: true } } } });
  if (cuota.estado === 'PAGADA' && antes?.estado !== 'PAGADA') {
    emitirEvento('cuota.pagada', { cuotaId: id });
    logDesdeReq(req, { accion: 'MARCAR_PAGADA', entidadTipo: 'FACTURA', entidadId: id, entidadNombre: nombreCuota(cuota) });
  } else if (antes?.estado === 'PAGADA' && cuota.estado !== 'PAGADA') {
    logDesdeReq(req, { accion: 'DESHACER_PAGO', entidadTipo: 'FACTURA', entidadId: id, entidadNombre: nombreCuota(cuota) });
  } else {
    logDesdeReq(req, { accion: 'EDITAR', entidadTipo: 'FACTURA', entidadId: id, entidadNombre: nombreCuota(cuota) });
  }
  res.json(cuota);
}));

r.delete('/:id', ah(async (req, res) => {
  const antes = await prisma.cuotaPago.findUnique({ where: { id: Number(req.params.id) }, include: { proyecto: { select: { nombre: true } } } });
  await softDelete('cuotaPago', req.params.id, req.usuario);
  logDesdeReq(req, { accion: 'ELIMINAR', entidadTipo: 'FACTURA', entidadId: Number(req.params.id), entidadNombre: antes ? nombreCuota(antes) : null });
  res.json({ ok: true });
}));

export default r;
