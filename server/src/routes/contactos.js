import { Router } from 'express';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';

const r = Router();

const ESTADOS = ['Nuevo', 'Abierto', 'En curso', 'Negocio abierto', 'Sin calificar', 'Intento de contacto', 'Conectado', 'Mal momento'];
const num = (v) => (v === '' || v == null ? null : Number(v));

const datos = (b) => ({
  nombre: String(b.nombre || '').trim(),
  correo: b.correo ? String(b.correo).trim() : null,
  telefono: b.telefono ? String(b.telefono).trim() : null,
  estado: ESTADOS.includes(b.estado) ? b.estado : 'Nuevo',
  empresaId: num(b.empresaId),
  notas: b.notas ? String(b.notas) : null,
});

// GET /api/contactos — lista filtrable (search / estado / empresaId).
r.get('/', ah(async (req, res) => {
  const where = {};
  if (req.query.estado) where.estado = req.query.estado;
  if (req.query.empresaId) where.empresaId = Number(req.query.empresaId);
  if (req.query.search) {
    const s = String(req.query.search);
    where.OR = [
      { nombre: { contains: s, mode: 'insensitive' } },
      { correo: { contains: s, mode: 'insensitive' } },
      { telefono: { contains: s, mode: 'insensitive' } },
    ];
  }
  const contactos = await prisma.contacto.findMany({
    where,
    include: { empresa: { select: { id: true, nombre: true } } },
    orderBy: { creadoEn: 'desc' },
  });
  res.json(contactos);
}));

// GET /api/contactos/exportar — CSV de los contactos visibles (mismos filtros).
const csvEscape = (v) => {
  const s = v == null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
r.get('/exportar', ah(async (req, res) => {
  const where = {};
  if (req.query.estado) where.estado = req.query.estado;
  if (req.query.empresaId) where.empresaId = Number(req.query.empresaId);
  if (req.query.search) {
    const s = String(req.query.search);
    where.OR = [
      { nombre: { contains: s, mode: 'insensitive' } },
      { correo: { contains: s, mode: 'insensitive' } },
      { telefono: { contains: s, mode: 'insensitive' } },
    ];
  }
  const contactos = await prisma.contacto.findMany({ where, include: { empresa: { select: { nombre: true } } }, orderBy: { creadoEn: 'desc' } });
  const cab = ['Nombre', 'Correo', 'Teléfono', 'Estado', 'Empresa', 'Fecha creación'];
  const filas = contactos.map((c) => [
    c.nombre, c.correo || '', c.telefono || '', c.estado, c.empresa?.nombre || '',
    new Date(c.creadoEn).toLocaleDateString('es-GT', { timeZone: 'America/Guatemala' }),
  ]);
  const csv = [cab, ...filas].map((f) => f.map(csvEscape).join(',')).join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="contactos-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send('﻿' + csv); // BOM para Excel
}));

r.post('/', ah(async (req, res) => {
  const d = datos(req.body);
  if (!d.nombre) return res.status(400).json({ error: 'El nombre es obligatorio' });
  const contacto = await prisma.contacto.create({ data: d, include: { empresa: { select: { id: true, nombre: true } } } });
  res.status(201).json(contacto);
}));

r.put('/:id', ah(async (req, res) => {
  const contacto = await prisma.contacto.update({
    where: { id: req.params.id },
    data: datos(req.body),
    include: { empresa: { select: { id: true, nombre: true } } },
  });
  res.json(contacto);
}));

r.delete('/:id', ah(async (req, res) => {
  await prisma.contacto.update({ where: { id: req.params.id }, data: { eliminado: true, fechaEliminacion: new Date() } });
  res.json({ ok: true });
}));

// POST /api/contactos/importar — inserta en bulk, omite duplicados por correo.
r.post('/importar', ah(async (req, res) => {
  const lista = Array.isArray(req.body) ? req.body : Array.isArray(req.body?.contactos) ? req.body.contactos : [];
  if (!lista.length) return res.status(400).json({ error: 'No se recibieron contactos' });

  // Mapa de empresas por nombre (para resolver la columna "empresa")
  const empresas = await prisma.empresa.findMany({ select: { id: true, nombre: true } });
  const empresaPorNombre = new Map(empresas.map((e) => [e.nombre.toLowerCase(), e.id]));

  // Correos ya existentes (no eliminados) para omitir duplicados
  const existentes = await prisma.contacto.findMany({ where: { correo: { not: null } }, select: { correo: true } });
  const correosVistos = new Set(existentes.map((c) => c.correo.toLowerCase()));

  // Normaliza un registro aceptando el formato nativo o el de HubSpot (claves con
  // acentos/mayúsculas). Concatena Nombre + Apellidos; ignora columnas desconocidas.
  const normalizar = (item) => {
    const lower = {};
    for (const k of Object.keys(item || {})) lower[k.toLowerCase().trim()] = item[k];
    const get = (...keys) => {
      for (const k of keys) { const v = lower[k]; if (v != null && String(v).trim() !== '') return String(v).trim(); }
      return '';
    };
    return {
      nombre: [get('nombre'), get('apellidos')].filter(Boolean).join(' '),
      correo: get('correo') || null,
      telefono: get('telefono', 'número de teléfono', 'numero de telefono') || null,
      estado: get('estado del lead', 'estado') || 'Nuevo',
      empresa: get('empresa') || null,
      empresaId: lower.empresaid != null && String(lower.empresaid).trim() !== '' ? Number(lower.empresaid) : null,
    };
  };

  let importados = 0, omitidos = 0;
  for (const crudo of lista) {
    const item = normalizar(crudo);
    if (!item.nombre) { omitidos++; continue; }
    if (item.correo && correosVistos.has(item.correo.toLowerCase())) { omitidos++; continue; }
    const empresaId = item.empresaId != null
      ? item.empresaId
      : (item.empresa ? empresaPorNombre.get(item.empresa.toLowerCase()) ?? null : null);
    await prisma.contacto.create({
      data: {
        nombre: item.nombre,
        correo: item.correo,
        telefono: item.telefono,
        estado: ESTADOS.includes(item.estado) ? item.estado : 'Nuevo',
        empresaId,
      },
    });
    if (item.correo) correosVistos.add(item.correo.toLowerCase());
    importados++;
  }
  res.json({ importados, omitidos });
}));

export default r;
