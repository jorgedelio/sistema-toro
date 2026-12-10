import { Router } from 'express';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { aGTQ } from '../services/fiscal.js';
import { obtenerConfig } from '../services/config.js';
import { softDelete } from '../utils/softDelete.js';
import { idEmpresaUnica } from '../services/empresa.js';
import { logDesdeReq, diffCampos } from '../services/log.js';
import multer from 'multer';
import { r2Disponible, subirArchivo, descargarArchivo, eliminarArchivo } from '../services/storage.js';
import { requiereCapacidad, exigirCapacidad } from '../permisos/capacidades.js';
import { cargarPagos, clientesEnPausa } from '../services/pagos.js';
import { ahoraGT } from '../automatizaciones/types.js';
import {
  datosBackoffice, camposQueCambian, nombreDuplicado, tipoImagenPorFirma, CAMPOS_CONFIG, CAMPOS_MARCA,
} from '../services/clientes.js';

const r = Router();

const CAMPOS_CLIENTE = ['nombre', 'contacto', 'email', 'telefono', 'nit', 'notas', 'activo', ...CAMPOS_CONFIG, ...CAMPOS_MARCA];

// Logo del cliente (imagen de cobro): PNG/JPG/WebP hasta 3 MB, firma validada.
const MAX_LOGO = 3 * 1024 * 1024;
const MIME_LOGO = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };
const subidaLogo = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_LOGO },
  fileFilter: (req, file, cb) => {
    if (Object.values(MIME_LOGO).includes(file.mimetype)) return cb(null, true);
    cb(Object.assign(new Error('Formato no permitido: usa PNG, JPG o WebP'), { status: 400 }));
  },
});

// El manejador global anuncia 10 MB; acá el límite es 3 MB y el mensaje lo dice.
const recibirLogo = (req, res, next) => subidaLogo.single('logo')(req, res, (err) => {
  if (err?.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ error: 'El logo supera el límite de 3 MB' });
  next(err);
});

const errorNombreRepetido = () => Object.assign(new Error('Ya existe un cliente con ese nombre'), { status: 409 });

r.get('/', ah(async (req, res) => {
  const where = {};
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
    include: { _count: { select: { proyectos: true, oportunidades: true } } },
  });
  res.json(clientes);
}));

// Exportar CSV. Debe ir antes de GET /:id.
const csvEscape = (v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
// Clientes y pagos (TORO Backoffice, Fase 2D): cifras del mes por cliente.
r.get('/pagos', requiereCapacidad('cobrar'), ah(async (req, res) => {
  const { tipoCambio } = await obtenerConfig();
  res.json(await cargarPagos(prisma, { ahora: ahoraGT(), tipoCambio }));
}));

// Clientes en «Pausar» (cuenta vencida hace más de 30 días). Solo id, nombre y
// días: sin montos, para que Producción sepa a quién no seguir entregando.
r.get('/en-pausa', ah(async (req, res) => {
  res.json([...(await clientesEnPausa(prisma, { ahora: ahoraGT() })).values()]);
}));

r.get('/exportar', ah(async (req, res) => {
  const clientes = await prisma.cliente.findMany({
    orderBy: { nombre: 'asc' },
    include: { proyectos: { where: { estado: 'ACTIVO', eliminado: false }, select: { id: true } } },
  });
  const cab = ['Nombre', 'Contacto principal', 'Proyectos activos', 'Estado'];
  const filas = clientes.map((c) => [c.nombre, c.contacto || c.email || '', String(c.proyectos.length), c.activo ? 'Activo' : 'Inactivo']);
  const csv = [cab, ...filas].map((f) => f.map(csvEscape).join(',')).join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="clientes-toro.csv"');
  res.send('﻿' + csv); // BOM para Excel
}));

// Importar en bulk. Detecta formato nativo o el CSV de HubSpot (Companies) por
// las columnas ("Nombre de la empresa" es el nombre del cliente en HubSpot).
// La empresa es siempre la única (una columna empresaId se ignora).
r.post('/importar', requiereCapacidad('clientes'), ah(async (req, res) => {
  const lista = Array.isArray(req.body) ? req.body : (Array.isArray(req.body?.clientes) ? req.body.clientes : []);
  if (!lista.length) return res.status(400).json({ error: 'No se recibieron clientes' });

  const empresaId = await idEmpresaUnica();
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
    };
  };

  let importados = 0, omitidos = 0;
  for (const crudo of lista) {
    const it = normalizar(crudo);
    if (!it.nombre || nombresVistos.has(it.nombre.toLowerCase())) { omitidos++; continue; }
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

// Alta: capacidad `clientes` (Backoffice: nuevoCliente). Incluye los datos de
// facturación y marca; el nombre no puede repetirse (sin acentos ni mayúsculas).
r.post('/', requiereCapacidad('clientes'), ah(async (req, res) => {
  const { contacto, email, telefono, nit, notas } = req.body;
  const nombre = String(req.body.nombre ?? '').trim();
  if (!nombre) return res.status(400).json({ error: 'El nombre es obligatorio' });
  const extra = datosBackoffice(req.body);
  if (await nombreDuplicado(prisma, nombre)) throw errorNombreRepetido();
  const cliente = await prisma.cliente.create({
    data: { empresaId: await idEmpresaUnica(), nombre, contacto, email, telefono, nit, notas, ...extra },
  });
  logDesdeReq(req, { accion: 'CREAR', entidadTipo: 'CLIENTE', entidadId: cliente.id, entidadNombre: cliente.nombre });
  res.status(201).json(cliente);
}));

// Edición. Los datos de siempre, como hoy. De los campos del Backoffice, solo
// se exige capacidad para los que CAMBIAN: facturación, crédito, paquete y
// nota → `config` (Gerencia); marca de la imagen y contenido → `clientes`.
r.put('/:id', ah(async (req, res) => {
  const id = Number(req.params.id);
  const { contacto, email, telefono, nit, notas, activo } = req.body;
  const antes = await prisma.cliente.findFirst({ where: { id, eliminado: false } });
  if (!antes) return res.status(404).json({ error: 'Cliente no encontrado' });
  const extra = datosBackoffice(req.body);
  if (camposQueCambian(extra, antes, CAMPOS_CONFIG).length) exigirCapacidad(req.usuario, 'config');
  if (camposQueCambian(extra, antes, CAMPOS_MARCA).length) exigirCapacidad(req.usuario, 'clientes');
  let nombre;
  if (req.body.nombre !== undefined) {
    nombre = String(req.body.nombre ?? '').trim();
    if (!nombre) return res.status(400).json({ error: 'El nombre es obligatorio' });
    if (nombre !== antes.nombre && await nombreDuplicado(prisma, nombre, id)) throw errorNombreRepetido();
  }
  const cliente = await prisma.cliente.update({
    where: { id },
    data: { nombre, contacto, email, telefono, nit, notas, activo, ...extra },
  });
  const diff = diffCampos(antes, cliente, CAMPOS_CLIENTE);
  logDesdeReq(req, { accion: 'EDITAR', entidadTipo: 'CLIENTE', entidadId: cliente.id, entidadNombre: cliente.nombre, valorAntes: diff?.antes, valorDespues: diff?.despues });
  res.json(cliente);
}));

// ── Logo (imagen de cobro) ──
// Se sirve por el API (mismo origen) para que el canvas de la imagen de cobro
// no quede «contaminado» y pueda copiarse/descargarse.
r.post('/:id/logo', requiereCapacidad('clientes'), recibirLogo, ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!req.file) return res.status(400).json({ error: 'No se recibió ninguna imagen' });
  const tipo = tipoImagenPorFirma(req.file.buffer);
  if (!tipo) return res.status(400).json({ error: 'El archivo no es una imagen PNG, JPG o WebP válida' });
  const cliente = await prisma.cliente.findFirst({ where: { id, eliminado: false }, select: { id: true, nombre: true, logo: true } });
  if (!cliente) return res.status(404).json({ error: 'Cliente no encontrado' });

  let valor;
  if (r2Disponible()) {
    valor = `clientes/${id}/logo-${Date.now()}.${tipo}`;
    await subirArchivo({ buffer: req.file.buffer, contentType: MIME_LOGO[tipo], clave: valor });
  } else {
    // Sin R2 (desarrollo): data URL, igual que la foto de perfil
    valor = `data:${MIME_LOGO[tipo]};base64,${req.file.buffer.toString('base64')}`;
  }
  if (cliente.logo && !cliente.logo.startsWith('data:') && r2Disponible()) eliminarArchivo(cliente.logo).catch(() => {});
  await prisma.cliente.update({ where: { id }, data: { logo: valor } });
  logDesdeReq(req, { accion: 'EDITAR', entidadTipo: 'CLIENTE', entidadId: id, entidadNombre: cliente.nombre, valorDespues: { logo: 'actualizado' } });
  res.status(201).json({ ok: true });
}));

r.delete('/:id/logo', requiereCapacidad('clientes'), ah(async (req, res) => {
  const id = Number(req.params.id);
  const cliente = await prisma.cliente.findFirst({ where: { id, eliminado: false }, select: { nombre: true, logo: true } });
  if (!cliente) return res.status(404).json({ error: 'Cliente no encontrado' });
  if (cliente.logo && !cliente.logo.startsWith('data:') && r2Disponible()) eliminarArchivo(cliente.logo).catch(() => {});
  await prisma.cliente.update({ where: { id }, data: { logo: null } });
  logDesdeReq(req, { accion: 'EDITAR', entidadTipo: 'CLIENTE', entidadId: id, entidadNombre: cliente.nombre, valorDespues: { logo: 'quitado' } });
  res.json({ ok: true });
}));

r.get('/:id/logo', ah(async (req, res) => {
  const cliente = await prisma.cliente.findFirst({ where: { id: Number(req.params.id), eliminado: false }, select: { logo: true } });
  const valor = cliente?.logo;
  if (!valor) return res.status(404).json({ error: 'Sin logo' });
  res.setHeader('Cache-Control', 'private, max-age=300');
  if (valor.startsWith('data:')) {
    const m = /^data:(.+?);base64,(.*)$/s.exec(valor);
    res.setHeader('Content-Type', m ? m[1] : 'application/octet-stream');
    return res.send(Buffer.from(m ? m[2] : '', 'base64'));
  }
  if (!r2Disponible()) return res.status(503).json({ error: 'El almacenamiento de archivos (R2) no está configurado' });
  const { body, contentType } = await descargarArchivo(valor);
  res.setHeader('Content-Type', contentType);
  body.pipe(res);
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
