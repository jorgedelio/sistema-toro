import { Router } from 'express';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';

const r = Router();

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

// Búsqueda global multi-módulo. Devuelve resultados agrupados por categoría,
// máx. 5 por categoría, ordenados por relevancia (exacto > prefijo > parcial).
// La extensión de Prisma ya filtra `eliminado: false` en las lecturas de nivel superior.
r.get('/', ah(async (req, res) => {
  const q = (req.query.q || '').trim();
  if (q.length < 2) return res.json({ q, grupos: [] });

  const ci = { contains: q, mode: 'insensitive' };
  const ql = q.toLowerCase();
  // Relevancia: 0 = coincidencia exacta, 1 = empieza con, 2 = contiene
  const score = (...campos) => {
    let mejor = 3;
    for (const c of campos) {
      if (!c) continue;
      const v = String(c).toLowerCase();
      if (v === ql) mejor = Math.min(mejor, 0);
      else if (v.startsWith(ql)) mejor = Math.min(mejor, 1);
      else if (v.includes(ql)) mejor = Math.min(mejor, 2);
    }
    return mejor;
  };
  const ordenar = (items) => items.sort((a, b) => a._score - b._score).slice(0, 5).map(({ _score, ...x }) => x);

  const [clientes, proyectos, cuotas, cotizaciones, oportunidades, pautas, campanias, costos, equipo] = await Promise.all([
    prisma.cliente.findMany({ where: { OR: [{ nombre: ci }, { nit: ci }] }, take: 20 }),
    prisma.proyecto.findMany({ where: { OR: [{ nombre: ci }, { cliente: { nombre: ci } }] }, include: { cliente: true }, take: 20 }),
    prisma.cuotaPago.findMany({ where: { OR: [{ descripcion: ci }, { numeroFactura: ci }] }, include: { proyecto: true }, take: 20 }),
    prisma.cotizacion.findMany({ where: { OR: [{ numero: ci }, { descripcion: ci }] }, include: { cliente: true }, take: 20 }),
    prisma.oportunidad.findMany({ where: { nombre: ci }, include: { cliente: true }, take: 20 }),
    prisma.pauta.findMany({ where: { nombre: ci }, take: 20 }),
    prisma.campania.findMany({ where: { nombre: ci }, include: { pauta: true }, take: 20 }),
    prisma.costo.findMany({ where: { descripcion: ci }, include: { proyecto: true, pauta: true }, take: 20 }),
    prisma.colaborador.findMany({ where: { OR: [{ nombre: ci }, { email: ci }] }, take: 20 }),
  ]);

  const grupos = [
    {
      tipo: 'Cliente', modulo: '/clientes',
      items: ordenar(clientes.map((c) => ({
        id: c.id, tipo: 'Cliente', titulo: c.nombre, subtitulo: c.nit ? `NIT ${c.nit}` : (c.contacto || ''),
        url: `/clientes/${c.id}`, modulo: '/clientes', _score: score(c.nombre, c.nit),
      }))),
    },
    {
      tipo: 'Proyecto', modulo: '/proyectos',
      items: ordenar(proyectos.map((p) => ({
        id: p.id, tipo: 'Proyecto', titulo: p.nombre, subtitulo: p.cliente?.nombre || '',
        url: `/proyectos/${p.id}`, modulo: '/proyectos', _score: score(p.nombre, p.cliente?.nombre),
      }))),
    },
    {
      tipo: 'Factura', modulo: '/facturas',
      items: ordenar(cuotas.map((c) => ({
        id: c.id, tipo: 'Factura', titulo: c.numeroFactura || c.descripcion || `Cuota #${c.numero}`,
        subtitulo: c.proyecto?.nombre || '', url: '/facturas', modulo: '/facturas',
        _score: score(c.numeroFactura, c.descripcion),
      }))),
    },
    {
      tipo: 'Cotización', modulo: '/cotizaciones',
      items: ordenar(cotizaciones.map((c) => ({
        id: c.id, tipo: 'Cotización', titulo: c.numero, subtitulo: c.cliente?.nombre || c.descripcion || '',
        url: `/cotizaciones/${c.id}`, modulo: '/cotizaciones', _score: score(c.numero, c.descripcion),
      }))),
    },
    {
      tipo: 'Oportunidad', modulo: '/pipeline',
      items: ordenar(oportunidades.map((o) => ({
        id: o.id, tipo: 'Oportunidad', titulo: o.nombre, subtitulo: o.cliente?.nombre || '',
        url: '/pipeline', modulo: '/pipeline', _score: score(o.nombre),
      }))),
    },
    {
      tipo: 'Pauta', modulo: '/pautas',
      items: ordenar(pautas.map((p) => ({
        id: p.id, tipo: 'Pauta', titulo: p.nombre, subtitulo: `${MESES[p.mes - 1] || ''} ${p.anio}`.trim(),
        url: `/pautas/${p.id}`, modulo: '/pautas', _score: score(p.nombre),
      }))),
    },
    {
      tipo: 'Campaña', modulo: '/campanias',
      items: ordenar(campanias.map((c) => ({
        id: c.id, tipo: 'Campaña', titulo: c.nombre, subtitulo: c.pauta?.nombre || '',
        url: '/campanias', modulo: '/campanias', _score: score(c.nombre),
      }))),
    },
    {
      tipo: 'Costo', modulo: '/costos',
      items: ordenar(costos.map((c) => ({
        id: c.id, tipo: 'Costo', titulo: c.descripcion, subtitulo: c.proyecto?.nombre || c.pauta?.nombre || '',
        url: '/costos', modulo: '/costos', _score: score(c.descripcion),
      }))),
    },
    {
      tipo: 'Equipo', modulo: '/colaboradores',
      items: ordenar(equipo.map((e) => ({
        id: e.id, tipo: 'Equipo', titulo: e.nombre, subtitulo: e.email || e.rol || '',
        url: `/colaboradores/${e.id}`, modulo: '/colaboradores', _score: score(e.nombre, e.email),
      }))),
    },
  ].filter((g) => g.items.length > 0);

  res.json({ q, grupos });
}));

export default r;
