import { Router } from 'express';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { filtroEmpresa, num } from '../utils/filtros.js';
import { aGTQ } from '../services/fiscal.js';
import { obtenerConfig } from '../services/config.js';
import { softDelete } from '../utils/softDelete.js';
import { logDesdeReq, diffCampos } from '../services/log.js';

const r = Router();

const CAMPOS_CLIENTE = ['empresaId', 'nombre', 'contacto', 'email', 'telefono', 'nit', 'notas', 'activo'];

r.get('/', ah(async (req, res) => {
  const where = { ...filtroEmpresa(req) };
  if (req.query.activo === 'true') where.activo = true;
  else if (req.query.activo === 'false') where.activo = false;
  if (req.query.search) {
    const s = String(req.query.search);
    where.OR = [
      { nombre: { contains: s, mode: 'insensitive' } },
      { nit: { contains: s, mode: 'insensitive' } },
    ];
  }
  const clientes = await prisma.cliente.findMany({
    where,
    orderBy: { nombre: 'asc' },
    include: { empresa: true, _count: { select: { proyectos: true, oportunidades: true } } },
  });
  res.json(clientes);
}));

// Exportar CSV (respeta el filtro de empresa). Debe ir antes de GET /:id.
const csvEscape = (v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
r.get('/exportar', ah(async (req, res) => {
  const clientes = await prisma.cliente.findMany({
    where: filtroEmpresa(req),
    orderBy: { nombre: 'asc' },
    include: { empresa: { select: { nombre: true } }, proyectos: { where: { estado: 'ACTIVO', eliminado: false }, select: { id: true } } },
  });
  const cab = ['Nombre', 'Empresa', 'Contacto principal', 'Proyectos activos', 'Estado'];
  const filas = clientes.map((c) => [c.nombre, c.empresa?.nombre || '', c.contacto || c.email || '', String(c.proyectos.length), c.activo ? 'Activo' : 'Inactivo']);
  const csv = [cab, ...filas].map((f) => f.map(csvEscape).join(',')).join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="clientes-delio.csv"');
  res.send('﻿' + csv); // BOM para Excel
}));

// Importar en bulk. Detecta formato nativo o HubSpot Empresas por las columnas.
// empresaId es obligatorio en el modelo: si no viene, se asigna la primera empresa
// como marcador para que el usuario la reasigne luego.
r.post('/importar', ah(async (req, res) => {
  const lista = Array.isArray(req.body) ? req.body : (Array.isArray(req.body?.clientes) ? req.body.clientes : []);
  if (!lista.length) return res.status(400).json({ error: 'No se recibieron clientes' });

  const empresaDefault = await prisma.empresa.findFirst({ orderBy: { id: 'asc' }, select: { id: true } });
  const existentes = await prisma.cliente.findMany({ select: { nombre: true } });
  const nombresVistos = new Set(existentes.map((c) => c.nombre.toLowerCase()));

  const normalizar = (item) => {
    const lower = {};
    for (const k of Object.keys(item || {})) lower[k.toLowerCase().trim()] = item[k];
    const get = (...keys) => { for (const k of keys) { const v = lower[k]; if (v != null && String(v).trim() !== '') return String(v).trim(); } return ''; };
    const estado = get('estado');
    return {
      nombre: get('nombre', 'nombre de la empresa'),
      contacto: get('contactoprincipal', 'contacto principal', 'contacto') || null,
      activo: estado ? estado.toLowerCase() !== 'inactivo' : true,
      empresaId: lower.empresaid != null && String(lower.empresaid).trim() !== '' ? Number(lower.empresaid) : null,
    };
  };

  let importados = 0, omitidos = 0;
  for (const crudo of lista) {
    const it = normalizar(crudo);
    if (!it.nombre || nombresVistos.has(it.nombre.toLowerCase())) { omitidos++; continue; }
    const empresaId = it.empresaId ?? empresaDefault?.id;
    if (!empresaId) { omitidos++; continue; }
    await prisma.cliente.create({ data: { nombre: it.nombre, contacto: it.contacto, activo: it.activo, empresaId } });
    nombresVistos.add(it.nombre.toLowerCase());
    importados++;
  }
  res.json({ importados, omitidos });
}));

// Ficha del cliente: historial completo y valor acumulado (cuotas pagadas, en GTQ)
r.get('/:id', ah(async (req, res) => {
  const id = Number(req.params.id);
  const cliente = await prisma.cliente.findUniqueOrThrow({
    where: { id },
    include: {
      empresa: true,
      proyectos: { include: { cuotas: true }, orderBy: { fechaInicio: 'desc' } },
      oportunidades: { orderBy: { fechaCreacion: 'desc' } },
      cotizaciones: { include: { lineas: true }, orderBy: { fecha: 'desc' } },
      contactos: { orderBy: { id: 'asc' } },
    },
  });
  const { tipoCambio } = await obtenerConfig();
  let valorAcumulado = 0;
  for (const p of cliente.proyectos) {
    for (const c of p.cuotas) {
      if (c.estado === 'PAGADA') valorAcumulado += aGTQ(c.monto, c.moneda, tipoCambio);
    }
  }
  res.json({ ...cliente, valorAcumulado });
}));

// Cliente 360°: KPIs consolidados + línea de tiempo de actividad
r.get('/:id/resumen', ah(async (req, res) => {
  const id = Number(req.params.id);
  const cliente = await prisma.cliente.findUniqueOrThrow({
    where: { id },
    include: {
      proyectos: { include: { cuotas: true } },
      cotizaciones: { include: { lineas: true } },
      oportunidades: true,
    },
  });
  const { tipoCambio } = await obtenerConfig();
  const g = (m, moneda) => aGTQ(m, moneda, tipoCambio);
  const ahora = new Date();
  const DIA = 86400000;

  // KPIs de facturación
  let facturadoTotal = 0, porCobrar = 0, hayVencidas = false;
  for (const p of cliente.proyectos) {
    for (const c of p.cuotas) {
      if (c.estado === 'PAGADA') facturadoTotal += g(c.monto, c.moneda);
      else { porCobrar += g(c.monto, c.moneda); if (new Date(c.fechaVencimiento) < ahora) hayVencidas = true; }
    }
  }
  const proyectosActivos = cliente.proyectos.filter((p) => p.estado === 'ACTIVO').length;
  const totalCotizacion = (cot) => cot.lineas.reduce((s, l) => s + Number(l.cantidad) * Number(l.precioUnitario), 0);
  const valorPipeline = cliente.cotizaciones
    .filter((c) => c.estado === 'ENVIADA')
    .reduce((s, c) => s + g(totalCotizacion(c), c.moneda), 0);
  const ticketPromedio = cliente.proyectos.length ? facturadoTotal / cliente.proyectos.length : 0;

  // Línea de tiempo de eventos
  const eventos = [];
  const push = (fecha, tipo, modulo, descripcion) => { if (fecha) eventos.push({ fecha: new Date(fecha).toISOString(), tipo, modulo, descripcion }); };
  for (const p of cliente.proyectos) {
    push(p.fechaInicio, 'Proyecto creado', '/proyectos', `Proyecto creado — ${p.nombre}`);
    if (p.estado === 'TERMINADO' && p.fechaFin) push(p.fechaFin, 'Proyecto terminado', '/proyectos', `Proyecto terminado — ${p.nombre}`);
    for (const c of p.cuotas) {
      const etq = c.numeroFactura || c.descripcion || `Cuota #${c.numero}`;
      const monto = `${c.moneda === 'USD' ? '$' : 'Q'}${Number(c.monto).toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      if (c.fechaEnvio) push(c.fechaEnvio, 'Factura enviada', '/facturas', `Factura ${etq} enviada — ${monto}`);
      if (c.estado === 'PAGADA' && c.fechaPago) push(c.fechaPago, 'Factura pagada', '/facturas', `Factura ${etq} pagada — ${monto}`);
      else if (c.estado === 'PENDIENTE' && new Date(c.fechaVencimiento) < ahora) push(c.fechaVencimiento, 'Factura vencida', '/facturas', `Factura ${etq} vencida — ${monto}`);
    }
  }
  for (const c of cliente.cotizaciones) {
    const estadoTxt = { BORRADOR: 'creada', ENVIADA: 'enviada', ACEPTADA: 'aceptada', RECHAZADA: 'rechazada' }[c.estado] || 'creada';
    push(c.fecha, `Cotización ${estadoTxt}`, '/cotizaciones', `Cotización ${c.numero} ${estadoTxt}`);
  }
  for (const o of cliente.oportunidades) {
    push(o.fechaCreacion, 'Oportunidad creada', '/pipeline', `Oportunidad creada — ${o.nombre}`);
    if (o.etapa === 'CIERRE_GANADO') push(o.fechaCierre || o.fechaCreacion, 'Oportunidad ganada', '/pipeline', `Oportunidad ganada — ${o.nombre}`);
    if (o.etapa === 'CIERRE_PERDIDO') push(o.fechaCierre || o.fechaCreacion, 'Oportunidad perdida', '/pipeline', `Oportunidad perdida — ${o.nombre}`);
  }
  eventos.sort((a, b) => new Date(b.fecha) - new Date(a.fecha));

  const ultimoContacto = eventos.length ? eventos[0].fecha : null;
  const diasUltimoContacto = ultimoContacto ? Math.floor((ahora - new Date(ultimoContacto)) / DIA) : null;

  res.json({
    kpis: { facturadoTotal, porCobrar, hayVencidas, proyectosActivos, valorPipeline, ultimoContacto, diasUltimoContacto, ticketPromedio, numProyectos: cliente.proyectos.length },
    eventos: eventos.slice(0, 50),
  });
}));

r.post('/', ah(async (req, res) => {
  const { empresaId, nombre, contacto, email, telefono, nit, notas } = req.body;
  const cliente = await prisma.cliente.create({
    data: { empresaId: num(empresaId), nombre, contacto, email, telefono, nit, notas },
  });
  logDesdeReq(req, { accion: 'CREAR', entidadTipo: 'CLIENTE', entidadId: cliente.id, entidadNombre: cliente.nombre });
  res.status(201).json(cliente);
}));

r.put('/:id', ah(async (req, res) => {
  const { empresaId, nombre, contacto, email, telefono, nit, notas, activo } = req.body;
  const antes = await prisma.cliente.findUnique({ where: { id: Number(req.params.id) } });
  const cliente = await prisma.cliente.update({
    where: { id: Number(req.params.id) },
    data: { empresaId: num(empresaId), nombre, contacto, email, telefono, nit, notas, activo },
  });
  const diff = diffCampos(antes, cliente, CAMPOS_CLIENTE);
  logDesdeReq(req, { accion: 'EDITAR', entidadTipo: 'CLIENTE', entidadId: cliente.id, entidadNombre: cliente.nombre, valorAntes: diff?.antes, valorDespues: diff?.despues });
  res.json(cliente);
}));

// Cambio rápido de estado activo/inactivo (toggle de la tabla)
r.patch('/:id', ah(async (req, res) => {
  const cliente = await prisma.cliente.update({
    where: { id: Number(req.params.id) },
    data: { activo: !!req.body.activo },
  });
  res.json(cliente);
}));

r.delete('/:id', ah(async (req, res) => {
  const antes = await prisma.cliente.findUnique({ where: { id: Number(req.params.id) } });
  await softDelete('cliente', req.params.id, req.usuario);
  logDesdeReq(req, { accion: 'ELIMINAR', entidadTipo: 'CLIENTE', entidadId: Number(req.params.id), entidadNombre: antes?.nombre });
  res.json({ ok: true });
}));

// ── Contactos del cliente (listado de equipo) ──
const datosContacto = (b) => ({ nombre: b.nombre || '', correo: b.correo || null, telefono: b.telefono || null, rol: b.rol || null });

r.post('/:id/contactos', ah(async (req, res) => {
  const contacto = await prisma.contactoCliente.create({
    data: { clienteId: Number(req.params.id), ...datosContacto(req.body) },
  });
  res.status(201).json(contacto);
}));

r.put('/:id/contactos/:cid', ah(async (req, res) => {
  const contacto = await prisma.contactoCliente.update({
    where: { id: Number(req.params.cid) },
    data: datosContacto(req.body),
  });
  res.json(contacto);
}));

r.delete('/:id/contactos/:cid', ah(async (req, res) => {
  await prisma.contactoCliente.delete({ where: { id: Number(req.params.cid) } });
  res.json({ ok: true });
}));

export default r;
