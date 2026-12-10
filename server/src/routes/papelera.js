import { Router } from 'express';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { logDesdeReq } from '../services/log.js';

const r = Router();

// modelo (en la URL) → modelo Prisma + tipo legible + cómo obtener el nombre + tipo de log
const REGISTRO = {
  cliente:     { prisma: 'cliente',     tipo: 'Cliente',     log: 'CLIENTE',      nombre: (x) => x.nombre },
  colaborador: { prisma: 'colaborador', tipo: 'Persona',     log: 'EQUIPO',       nombre: (x) => x.nombre },
  oportunidad: { prisma: 'oportunidad', tipo: 'Oportunidad', log: 'OPORTUNIDAD',  nombre: (x) => x.nombre },
  cotizacion:  { prisma: 'cotizacion',  tipo: 'Cotización',  log: 'COTIZACION',   nombre: (x) => x.numero },
  proyecto:    { prisma: 'proyecto',    tipo: 'Proyecto',    log: 'PROYECTO',     nombre: (x) => x.nombre },
  cuota:       { prisma: 'cuotaPago',   tipo: 'Factura',     log: 'FACTURA',      nombre: (x) => x.descripcion || `Cuota ${x.numero}` },
  costo:       { prisma: 'costo',       tipo: 'Costo',       log: 'COSTO',        nombre: (x) => x.descripcion },
  gastoFijo:   { prisma: 'gastoFijo',   tipo: 'Gasto fijo',  log: 'GASTO_FIJO',   nombre: (x) => x.nombre },
  cuentaBancaria: { prisma: 'cuentaBancaria', tipo: 'Cuenta bancaria', log: 'BANCO', nombre: (x) => x.nombre },
  estadoCuentaTarjeta: { prisma: 'estadoCuentaTarjeta', tipo: 'Estado de cuenta (tarjeta)', log: 'TARJETA', nombre: (x) => `Tarjeta ${x.mes}: ${x.nombre}` },
  pauta:       { prisma: 'pauta',       tipo: 'Pauta',       log: 'PAUTA',        nombre: (x) => x.nombre },
  campania:    { prisma: 'campania',    tipo: 'Campaña',     log: 'CAMPAÑA',      nombre: (x) => x.nombre },
};

// Lista todos los elementos eliminados de todos los modelos (más recientes primero)
r.get('/', ah(async (req, res) => {
  const items = [];
  for (const [modelo, def] of Object.entries(REGISTRO)) {
    const filas = await prisma[def.prisma].findMany({ where: { eliminado: true } });
    for (const x of filas) {
      items.push({
        modelo,
        tipo: def.tipo,
        id: x.id,
        nombre: def.nombre(x) || `#${x.id}`,
        eliminadoPor: x.eliminadoPor,
        fechaEliminacion: x.fechaEliminacion,
      });
    }
  }
  items.sort((a, b) => new Date(b.fechaEliminacion || 0) - new Date(a.fechaEliminacion || 0));
  res.json(items);
}));

// Restaurar: vuelve a su módulo original
r.patch('/:modelo/:id/restaurar', ah(async (req, res) => {
  const def = REGISTRO[req.params.modelo];
  if (!def) return res.status(400).json({ error: 'Tipo no válido' });
  const id = Number(req.params.id);
  const reg = await prisma[def.prisma].update({
    where: { id },
    data: { eliminado: false, fechaEliminacion: null, eliminadoPor: null },
  });
  logDesdeReq(req, { accion: 'RESTAURAR', entidadTipo: def.log, entidadId: id, entidadNombre: def.nombre(reg) || `#${id}` });
  res.json({ ok: true });
}));

// Eliminación permanente e irreversible
r.delete('/:modelo/:id', ah(async (req, res) => {
  const def = REGISTRO[req.params.modelo];
  if (!def) return res.status(400).json({ error: 'Tipo no válido' });
  const id = Number(req.params.id);
  const reg = await prisma[def.prisma].findUnique({ where: { id } });
  await prisma[def.prisma].delete({ where: { id } });
  logDesdeReq(req, { accion: 'ELIMINAR', entidadTipo: def.log, entidadId: id, entidadNombre: reg ? (def.nombre(reg) || `#${id}`) : `#${id}`, valorAntes: { permanente: true } });
  res.json({ ok: true });
}));

export default r;
