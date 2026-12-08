import { Router } from 'express';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';

const r = Router();

const incluirUsuario = { usuario: { select: { id: true, nombre: true, email: true, rol: true } } };

// Construye el filtro WHERE a partir de los query params. Aplica RBAC: los usuarios
// que no son ADMIN solo ven sus propias acciones.
function construirWhere(req) {
  const where = {};
  const esAdmin = req.usuario.rol === 'ADMIN';
  if (!esAdmin) {
    where.usuarioId = req.usuario.id; // Editor/Lector: solo lo suyo
  } else if (req.query.usuarioId) {
    where.usuarioId = Number(req.query.usuarioId);
  }
  if (req.query.accion) where.accion = req.query.accion;
  if (req.query.entidadTipo) where.entidadTipo = req.query.entidadTipo;
  if (req.query.entidadId) where.entidadId = Number(req.query.entidadId);
  if (req.query.desde || req.query.hasta) {
    where.creadoEn = {};
    if (req.query.desde) where.creadoEn.gte = new Date(req.query.desde);
    if (req.query.hasta) {
      const h = new Date(req.query.hasta);
      h.setHours(23, 59, 59, 999); // incluir todo el día "hasta"
      where.creadoEn.lte = h;
    }
  }
  return where;
}

// GET /api/logs — log filtrado y paginado. Se muestran como máximo los 100 más
// recientes (el historial completo se obtiene vía /logs/csv).
const MAX_LOGS = 100;
r.get('/', ah(async (req, res) => {
  const where = construirWhere(req);
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
  const realTotal = await prisma.logActividad.count({ where });
  const total = Math.min(realTotal, MAX_LOGS); // tope visible
  const skip = (page - 1) * limit;
  const take = Math.max(0, Math.min(limit, MAX_LOGS - skip)); // no traer más allá del registro 100
  const logs = take === 0 ? [] : await prisma.logActividad.findMany({
    where,
    orderBy: { creadoEn: 'desc' },
    skip,
    take,
    include: incluirUsuario,
  });
  res.json({ total, page, limit, logs, totalReal: realTotal });
}));

// GET /api/logs/csv — exporta el log filtrado (respeta los mismos filtros y RBAC).
const csvEscape = (v) => {
  const s = v == null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const resumenCambios = (log) => {
  if (!log.valorAntes && !log.valorDespues) return '';
  const a = log.valorAntes || {}, d = log.valorDespues || {};
  const claves = [...new Set([...Object.keys(a), ...Object.keys(d)])];
  return claves.map((k) => `${k}: ${a[k] ?? '—'} → ${d[k] ?? '—'}`).join('; ');
};

r.get('/csv', ah(async (req, res) => {
  const where = construirWhere(req);
  const logs = await prisma.logActividad.findMany({ where, orderBy: { creadoEn: 'desc' }, take: 5000, include: incluirUsuario });
  const cabecera = ['Fecha', 'Usuario', 'Acción', 'Módulo', 'Elemento', 'Detalle', 'IP'];
  const filas = logs.map((l) => [
    new Date(l.creadoEn).toLocaleString('es-GT', { timeZone: 'America/Guatemala' }),
    l.usuarioNombre,
    l.accion,
    l.entidadTipo,
    l.entidadNombre || (l.entidadId != null ? `#${l.entidadId}` : ''),
    resumenCambios(l),
    l.ip || '',
  ]);
  const csv = [cabecera, ...filas].map((f) => f.map(csvEscape).join(',')).join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="log-actividad-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send('﻿' + csv); // BOM para que Excel reconozca UTF-8
}));

export default r;
