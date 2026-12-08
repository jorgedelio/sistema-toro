import { Router } from 'express';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { softDelete } from '../utils/softDelete.js';
import { filtroEmpresa, num, fecha } from '../utils/filtros.js';
import { generarPDFCotizacion, generarPDFCotizacionPlantilla } from '../services/pdf.js';
import { crearProyectoDesde, totalCotizacion } from '../services/automatizaciones.js';
import { r2Disponible, descargarArchivo } from '../services/storage.js';
import { obtenerConfig } from '../services/config.js';
import { logDesdeReq, diffCampos } from '../services/log.js';
import { emitirEvento } from '../automatizaciones/index.js';

const r = Router();

const CAMPOS_COT = ['clienteId', 'estado', 'tipo', 'moneda', 'plantilla', 'proyectoNombre', 'descripcion', 'incluye', 'noIncluye', 'validezDias', 'notas'];
const nombreCot = (c) => `${c?.numero || 'Cotización'}${c?.proyectoNombre ? ` — ${c.proyectoNombre}` : ''}`;

// Resuelve un valor de imagen (data URL o clave R2) a Buffer para incrustar en el PDF
async function bufferImagen(valor) {
  if (!valor) return null;
  try {
    if (valor.startsWith('data:')) {
      const m = /^data:.+?;base64,(.*)$/s.exec(valor);
      return m ? Buffer.from(m[1], 'base64') : null;
    }
    if (r2Disponible()) {
      const { body } = await descargarArchivo(valor);
      const chunks = [];
      for await (const c of body) chunks.push(c);
      return Buffer.concat(chunks);
    }
  } catch { /* sin imagen */ }
  return null;
}

const incluir = { cliente: true, empresa: true, oportunidad: true, lineas: { orderBy: { orden: 'asc' } }, proyectos: { select: { id: true } } };

const conTotal = (c) => ({ ...c, total: totalCotizacion(c) });

r.get('/', ah(async (req, res) => {
  const where = { ...filtroEmpresa(req) };
  if (req.query.estado) where.estado = req.query.estado;
  const cotizaciones = await prisma.cotizacion.findMany({ where, orderBy: { fecha: 'desc' }, include: incluir });
  res.json(cotizaciones.map(conTotal));
}));

r.get('/:id', ah(async (req, res) => {
  const c = await prisma.cotizacion.findUniqueOrThrow({ where: { id: Number(req.params.id) }, include: incluir });
  res.json(conTotal(c));
}));

const mapLineas = (lineas) => (lineas || []).map((l, i) => ({
  descripcion: l.descripcion || '',
  detalle: l.detalle || null,
  cantidad: num(l.cantidad) ?? 1,
  precioUnitario: num(l.precioUnitario) ?? 0,
  orden: i,
}));

// Campos de marca/contenido que comparten POST y PUT
const camposCotizacion = (b) => ({
  tipo: b.tipo,
  moneda: b.moneda,
  plantilla: b.plantilla || 'delio',
  plantillaId: num(b.plantillaId) || null,
  proyectoNombre: b.proyectoNombre ?? null,
  descripcion: b.descripcion ?? null,
  incluye: b.incluye ?? null,
  noIncluye: b.noIncluye ?? null,
  validezDias: num(b.validezDias) ?? 30,
  notas: b.notas ?? null,
});

r.post('/', ah(async (req, res) => {
  const { empresaId, clienteId, oportunidadId, lineas } = req.body;
  const anio = new Date().getFullYear();
  const cotizacion = await prisma.$transaction(async (tx) => {
    const creada = await tx.cotizacion.create({
      data: {
        numero: `TMP-${Date.now()}`,
        empresaId: num(empresaId),
        clienteId: num(clienteId),
        oportunidadId: num(oportunidadId) || null,
        ...camposCotizacion(req.body),
        lineas: { create: mapLineas(lineas) },
      },
    });
    return tx.cotizacion.update({
      where: { id: creada.id },
      data: { numero: `COT-${anio}-${String(creada.id).padStart(3, '0')}` },
      include: incluir,
    });
  });
  logDesdeReq(req, { accion: 'CREAR', entidadTipo: 'COTIZACION', entidadId: cotizacion.id, entidadNombre: nombreCot(cotizacion) });
  res.status(201).json(conTotal(cotizacion));
}));

// Duplicar cotización: nueva en estado BORRADOR con las mismas líneas y contenido.
// No copia: número correlativo (se asigna el siguiente), estado ni archivos.
r.post('/:id/duplicar', ah(async (req, res) => {
  const orig = await prisma.cotizacion.findUniqueOrThrow({
    where: { id: Number(req.params.id) },
    include: { lineas: { orderBy: { orden: 'asc' } } },
  });
  const b = req.body;
  const anio = new Date().getFullYear();
  const cotizacion = await prisma.$transaction(async (tx) => {
    const creada = await tx.cotizacion.create({
      data: {
        numero: `TMP-${Date.now()}`,
        empresaId: num(b.empresaId) ?? orig.empresaId,
        clienteId: num(b.clienteId) ?? orig.clienteId,
        oportunidadId: null,
        estado: 'BORRADOR',
        tipo: orig.tipo,
        moneda: orig.moneda,
        plantilla: b.plantilla || orig.plantilla,
        plantillaId: num(b.plantillaId) ?? orig.plantillaId,
        proyectoNombre: orig.proyectoNombre,
        descripcion: orig.descripcion,
        incluye: orig.incluye,
        noIncluye: orig.noIncluye,
        validezDias: orig.validezDias,
        notas: orig.notas,
        fecha: fecha(b.fecha) || new Date(),
        lineas: { create: orig.lineas.map((l, i) => ({ descripcion: l.descripcion, detalle: l.detalle, cantidad: l.cantidad, precioUnitario: l.precioUnitario, orden: i })) },
      },
    });
    return tx.cotizacion.update({ where: { id: creada.id }, data: { numero: `COT-${anio}-${String(creada.id).padStart(3, '0')}` } });
  });
  logDesdeReq(req, { accion: 'DUPLICAR', entidadTipo: 'COTIZACION', entidadId: cotizacion.id, entidadNombre: nombreCot(cotizacion), valorAntes: { origen: orig.numero } });
  res.status(201).json({ id: cotizacion.id });
}));

r.put('/:id', ah(async (req, res) => {
  const id = Number(req.params.id);
  const { clienteId, oportunidadId, estado, lineas } = req.body;
  const antes = await prisma.cotizacion.findUnique({ where: { id } });
  const cotizacion = await prisma.$transaction(async (tx) => {
    if (Array.isArray(lineas)) {
      await tx.lineaCotizacion.deleteMany({ where: { cotizacionId: id } });
    }
    return tx.cotizacion.update({
      where: { id },
      data: {
        clienteId: num(clienteId),
        oportunidadId: num(oportunidadId) || null,
        ...camposCotizacion(req.body),
        estado,
        lineas: Array.isArray(lineas) ? { create: mapLineas(lineas) } : undefined,
      },
      include: incluir,
    });
  });
  const diff = diffCampos(antes, cotizacion, CAMPOS_COT);
  if (estado === 'ENVIADA' && antes?.estado !== 'ENVIADA') {
    logDesdeReq(req, { accion: 'ENVIAR_COTIZACION', entidadTipo: 'COTIZACION', entidadId: cotizacion.id, entidadNombre: nombreCot(cotizacion) });
    emitirEvento('cotizacion.enviada', { cotizacionId: cotizacion.id, oportunidadId: cotizacion.oportunidadId, forzar: false });
  } else {
    logDesdeReq(req, { accion: 'EDITAR', entidadTipo: 'COTIZACION', entidadId: cotizacion.id, entidadNombre: nombreCot(cotizacion), valorAntes: diff?.antes, valorDespues: diff?.despues });
  }
  res.json(conTotal(cotizacion));
}));

r.patch('/:id/estado', ah(async (req, res) => {
  const antes = await prisma.cotizacion.findUnique({ where: { id: Number(req.params.id) }, select: { estado: true } });
  const cotizacion = await prisma.cotizacion.update({
    where: { id: Number(req.params.id) },
    data: { estado: req.body.estado },
    include: incluir,
  });
  const accion = cotizacion.estado === 'ENVIADA' && antes?.estado !== 'ENVIADA' ? 'ENVIAR_COTIZACION' : 'CAMBIAR_ESTADO';
  logDesdeReq(req, { accion, entidadTipo: 'COTIZACION', entidadId: cotizacion.id, entidadNombre: nombreCot(cotizacion), valorAntes: { estado: antes?.estado }, valorDespues: { estado: cotizacion.estado } });
  if (accion === 'ENVIAR_COTIZACION') {
    emitirEvento('cotizacion.enviada', { cotizacionId: cotizacion.id, oportunidadId: cotizacion.oportunidadId, forzar: false });
  }
  res.json(conTotal(cotizacion));
}));

// Conversión a proyecto con un clic (marca la cotización como aceptada)
r.post('/:id/convertir', ah(async (req, res) => {
  const id = Number(req.params.id);
  const cotizacion = await prisma.cotizacion.findUniqueOrThrow({ where: { id }, include: incluir });
  const existente = await prisma.proyecto.findFirst({ where: { cotizacionId: id } });
  if (existente) return res.status(409).json({ error: 'Esta cotización ya tiene un proyecto generado' });
  await prisma.cotizacion.update({ where: { id }, data: { estado: 'ACEPTADA' } });
  // TODO(automatizaciones): emitir aquí `cotizacion.aceptada` cuando exista una
  // regla DB_EVENT que lo consuma (hoy no se emite para no dejar emisores muertos).
  const proyecto = await crearProyectoDesde({ cotizacion, oportunidad: cotizacion.oportunidad });
  res.status(201).json(proyecto);
}));

r.get('/:id/pdf', ah(async (req, res) => {
  const cotizacion = await prisma.cotizacion.findUniqueOrThrow({
    where: { id: Number(req.params.id) },
    include: { ...incluir, plantillaRef: { include: { empresaEmisora: true } } },
  });

  // Resolver plantilla: la asociada, o la predeterminada como respaldo
  let plantilla = cotizacion.plantillaRef;
  if (!plantilla) {
    plantilla = await prisma.plantillaCotizacion.findFirst({
      where: { porDefecto: true },
      include: { empresaEmisora: true },
    });
  }

  // Sin plantilla: PDF de marca clásico. Su encabezado es negro, así que se usa el
  // logo para fondo oscuro (logoOscuro); si no hay logo, el generador cae al título
  // de texto. Mismo origen de logo que el PDF de Proyecto (logo global del sistema).
  if (!plantilla) {
    const { logoOscuro, logoClaro } = await obtenerConfig();
    const logoBuffer = await bufferImagen(logoOscuro || logoClaro);
    return generarPDFCotizacion(cotizacion, { logoBuffer }, res);
  }

  const tema = req.query.tema === 'oscuro' ? 'oscuro' : 'claro';

  // Logo: el de la plantilla; si no tiene, el logo general del sistema según el tema
  let logoBuffer = await bufferImagen(plantilla.logoUrl);
  if (!logoBuffer) {
    const { logoOscuro, logoClaro } = await obtenerConfig();
    logoBuffer = await bufferImagen(tema === 'oscuro' ? (logoOscuro || logoClaro) : (logoClaro || logoOscuro));
  }

  generarPDFCotizacionPlantilla(cotizacion, plantilla, { tema, logoBuffer }, res);
}));

r.delete('/:id', ah(async (req, res) => {
  const antes = await prisma.cotizacion.findUnique({ where: { id: Number(req.params.id) } });
  await softDelete('cotizacion', req.params.id, req.usuario);
  logDesdeReq(req, { accion: 'ELIMINAR', entidadTipo: 'COTIZACION', entidadId: Number(req.params.id), entidadNombre: antes ? nombreCot(antes) : null });
  res.json({ ok: true });
}));

export default r;
