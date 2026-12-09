import { Router } from 'express';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { num, fecha } from '../utils/filtros.js';
import { empresaUnica, idEmpresaUnica } from '../services/empresa.js';
import { softDelete } from '../utils/softDelete.js';
import { generarPDFPauta } from '../services/pdf.js';
import { obtenerConfig } from '../services/config.js';
import { r2Disponible, descargarArchivo } from '../services/storage.js';
import { logDesdeReq, diffCampos } from '../services/log.js';

const r = Router();

const CAMPOS_PAUTA = ['nombre', 'mes', 'anio', 'leads', 'pedidos', 'ventas', 'comision', 'meta', 'moneda'];

// Logo de marca según el tema (data URL o clave R2) → Buffer para el PDF
async function logoBufferPorTema(tema) {
  const { logoOscuro, logoClaro } = await obtenerConfig();
  const valor = tema === 'oscuro' ? (logoOscuro || logoClaro) : (logoClaro || logoOscuro);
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
  } catch { /* sin logo */ }
  return null;
}

const datos = (b) => ({
  nombre: b.nombre,
  mes: num(b.mes) ?? 1,
  anio: num(b.anio) ?? new Date().getFullYear(),
  leads: num(b.leads) ?? 0,
  pedidos: num(b.pedidos) ?? 0,
  ventas: num(b.ventas) ?? 0,
  comision: num(b.comision) ?? 0,
  meta: num(b.meta) ?? 0,
  moneda: b.moneda || 'GTQ',
});

r.get('/', ah(async (req, res) => {
  const where = {};
  if (req.query.anio) where.anio = Number(req.query.anio);
  if (req.query.mes) where.mes = Number(req.query.mes);
  const pautas = await prisma.pauta.findMany({
    where,
    orderBy: [{ anio: 'desc' }, { mes: 'desc' }],
    include: { _count: { select: { campanias: true } } },
  });
  // Leads = suma de los leads de las campañas asociadas (no eliminadas), no el valor guardado.
  const ids = pautas.map((p) => p.id);
  const sumas = ids.length
    ? await prisma.campania.groupBy({ by: ['pautaId'], where: { pautaId: { in: ids } }, _sum: { leads: true } })
    : [];
  const leadsPorPauta = Object.fromEntries(sumas.map((s) => [s.pautaId, s._sum.leads || 0]));
  res.json(pautas.map((p) => ({ ...p, leads: leadsPorPauta[p.id] || 0 })));
}));

// Detalle con campañas y sus costos (para las tarjetas KPI de la pauta)
r.get('/:id', ah(async (req, res) => {
  const pauta = await prisma.pauta.findUniqueOrThrow({
    where: { id: Number(req.params.id) },
    include: {
      campanias: { where: { eliminado: false }, include: { costos: true }, orderBy: { fechaInicio: 'desc' } },
      costos: { where: { eliminado: false }, include: { colaborador: true }, orderBy: { fecha: 'desc' } },
    },
  });
  // Leads = suma de los leads de las campañas asociadas (no el valor guardado).
  const leads = pauta.campanias.reduce((s, c) => s + (c.leads || 0), 0);
  res.json({ ...pauta, leads });
}));

// Reporte PDF de la pauta (KPIs, campañas y costos en una página)
r.get('/:id/pdf', ah(async (req, res) => {
  const pauta = await prisma.pauta.findUniqueOrThrow({
    where: { id: Number(req.params.id) },
    include: {
      campanias: { where: { eliminado: false }, include: { costos: true }, orderBy: { fechaInicio: 'desc' } },
      costos: { where: { eliminado: false }, orderBy: { fecha: 'desc' } },
    },
  });
  const { tipoCambio } = await obtenerConfig();
  const tema = req.query.tema === 'oscuro' ? 'oscuro' : 'claro';
  const impuestos = req.query.impuestos === 'true';
  const logoBuffer = await logoBufferPorTema(tema);
  logDesdeReq(req, { accion: 'EXPORTAR_PDF', entidadTipo: 'PAUTA', entidadId: pauta.id, entidadNombre: pauta.nombre });
  generarPDFPauta(pauta, { tema, logoBuffer, tipoCambio, impuestos, emisor: await empresaUnica() }, res);
}));

r.post('/', ah(async (req, res) => {
  const moneda = req.body.moneda || 'GTQ';
  // Campañas asociadas opcionales (se ignoran filas sin nombre)
  const campanias = (Array.isArray(req.body.campanias) ? req.body.campanias : [])
    .filter((c) => c && c.nombre && c.nombre.trim())
    .map((c) => ({
      nombre: c.nombre.trim(),
      presupuesto: num(c.presupuesto) ?? 0,
      moneda,
      fechaInicio: fecha(c.fechaInicio) || new Date(),
    }));
  const pauta = await prisma.pauta.create({
    data: {
      ...datos(req.body),
      empresaId: await idEmpresaUnica(),
      ...(campanias.length ? { campanias: { create: campanias } } : {}),
    },
  });
  logDesdeReq(req, { accion: 'CREAR', entidadTipo: 'PAUTA', entidadId: pauta.id, entidadNombre: pauta.nombre });
  res.status(201).json(pauta);
}));

r.patch('/:id', ah(async (req, res) => {
  const antes = await prisma.pauta.findUnique({ where: { id: Number(req.params.id) } });
  const pauta = await prisma.pauta.update({ where: { id: Number(req.params.id) }, data: datos(req.body) });
  const diff = diffCampos(antes, pauta, CAMPOS_PAUTA);
  logDesdeReq(req, { accion: 'EDITAR', entidadTipo: 'PAUTA', entidadId: pauta.id, entidadNombre: pauta.nombre, valorAntes: diff?.antes, valorDespues: diff?.despues });
  res.json(pauta);
}));

r.delete('/:id', ah(async (req, res) => {
  const antes = await prisma.pauta.findUnique({ where: { id: Number(req.params.id) } });
  await softDelete('pauta', req.params.id, req.usuario);
  logDesdeReq(req, { accion: 'ELIMINAR', entidadTipo: 'PAUTA', entidadId: Number(req.params.id), entidadNombre: antes?.nombre });
  res.json({ ok: true });
}));

export default r;
