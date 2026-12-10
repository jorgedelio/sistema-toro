import { Router } from 'express';
import { prisma } from '../db.js';
import { ah } from '../middleware/errores.js';
import { softDelete } from '../utils/softDelete.js';
import { num, fecha, fechaONull } from '../utils/filtros.js';
import { empresaUnica, idEmpresaUnica } from '../services/empresa.js';
import { utilidadDeProyecto } from '../services/reportes.js';
import { generarPDFProyecto } from '../services/pdf.js';
import { obtenerConfig } from '../services/config.js';
import { r2Disponible, descargarArchivo } from '../services/storage.js';
import { emitirEvento } from '../automatizaciones/index.js';
import { logDesdeReq, diffCampos } from '../services/log.js';
import { proximoAlReactivar } from '../services/fees.js';
import { ahoraGT } from '../automatizaciones/types.js';

const r = Router();

const ETAPA_INICIAL = 'GRABACION';
const CAMPOS_PROYECTO = ['clienteId', 'nombre', 'tipo', 'valorTotal', 'moneda', 'fechaInicio', 'fechaFin', 'margenObjetivo', 'numEpisodios', 'estado', 'notas'];

// Logo de marca según el tema (data URL o clave R2) → Buffer para incrustar en el PDF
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

r.get('/', ah(async (req, res) => {
  const where = {};
  if (req.query.clienteId) where.clienteId = Number(req.query.clienteId);
  if (req.query.estado) where.estado = req.query.estado;
  const proyectos = await prisma.proyecto.findMany({
    where,
    orderBy: [{ estado: 'asc' }, { fechaInicio: 'desc' }],
    include: { cliente: true, cuotas: { where: { eliminado: false } }, _count: { select: { unidades: true } } },
  });
  res.json(proyectos);
}));

r.get('/:id', ah(async (req, res) => {
  const proyecto = await prisma.proyecto.findUniqueOrThrow({
    where: { id: Number(req.params.id) },
    include: {
      cliente: true,
      cotizacion: true,
      cuotas: { where: { eliminado: false }, orderBy: { fechaVencimiento: 'asc' } },
      costos: { where: { estadoPago: { not: 'RECHAZADA' } }, include: { colaborador: true }, orderBy: { fecha: 'desc' } },
      unidades: { include: { asignaciones: { include: { colaborador: true } } }, orderBy: { posicion: 'asc' } },
    },
  });
  const utilidad = await utilidadDeProyecto(proyecto);
  res.json({ ...proyecto, utilidad });
}));

// Reporte PDF del proyecto (encabezado, resumen financiero, plan de pagos y costos directos)
r.get('/:id/pdf', ah(async (req, res) => {
  const proyecto = await prisma.proyecto.findUniqueOrThrow({
    where: { id: Number(req.params.id) },
    include: {
      cliente: true,
      cuotas: { where: { eliminado: false }, orderBy: { fechaVencimiento: 'asc' } },
      costos: { where: { estadoPago: { not: 'RECHAZADA' } }, include: { colaborador: true }, orderBy: { fecha: 'desc' } },
    },
  });
  const utilidad = await utilidadDeProyecto(proyecto);
  const tema = req.query.tema === 'oscuro' ? 'oscuro' : 'claro';
  const logoBuffer = await logoBufferPorTema(tema);
  logDesdeReq(req, { accion: 'EXPORTAR_PDF', entidadTipo: 'PROYECTO', entidadId: proyecto.id, entidadNombre: proyecto.nombre });
  await generarPDFProyecto(proyecto, utilidad, { tema, logoBuffer, emisor: await empresaUnica() }, res);
}));

// Crea proyecto + plan de pagos (cuotas[]) + unidades de producción si numEpisodios
r.post('/', ah(async (req, res) => {
  const { clienteId, cotizacionId, oportunidadId, nombre, tipo, valorTotal, moneda,
          fechaInicio, fechaFin, margenObjetivo, numEpisodios, notas, cuotas } = req.body;
  const proyecto = await prisma.proyecto.create({
    data: {
      empresaId: await idEmpresaUnica(),
      clienteId: num(clienteId),
      cotizacionId: num(cotizacionId) || null,
      oportunidadId: num(oportunidadId) || null,
      nombre,
      tipo,
      valorTotal: num(valorTotal) ?? 0,
      moneda,
      fechaInicio: fecha(fechaInicio) || new Date(),
      fechaFin: tipo === 'RECURRENTE' ? null : fechaONull(fechaFin),
      margenObjetivo: num(margenObjetivo) || null,
      numEpisodios: num(numEpisodios) || null,
      notas,
      cuotas: tipo === 'PROYECTO' && Array.isArray(cuotas) && cuotas.length
        ? {
            create: cuotas.map((c, i) => ({
              numero: i + 1,
              descripcion: c.descripcion || `Cuota ${i + 1}`,
              monto: num(c.monto) ?? 0,
              moneda,
              fechaVencimiento: fecha(c.fechaVencimiento) || new Date(),
            })),
          }
        : undefined,
      // Plantilla: N episodios → N unidades de trabajo en etapa inicial
      unidades: num(numEpisodios)
        ? {
            create: Array.from({ length: num(numEpisodios) }, (_, i) => ({
              nombre: `Ep. ${i + 1}`,
              etapa: ETAPA_INICIAL,
              posicion: i,
            })),
          }
        : undefined,
    },
    include: { cuotas: true, unidades: true },
  });
  emitirEvento('proyecto.creado', { proyectoId: proyecto.id });
  logDesdeReq(req, { accion: 'CREAR', entidadTipo: 'PROYECTO', entidadId: proyecto.id, entidadNombre: proyecto.nombre });
  res.status(201).json(proyecto);
}));

// Duplicar proyecto: copia campos + cuotas (fechas reseteadas) + costos directos (con colaborador).
// No copia: facturas pagadas/historial de pago, estado (nuevo siempre ACTIVO) ni archivos.
r.post('/:id/duplicar', ah(async (req, res) => {
  const orig = await prisma.proyecto.findUniqueOrThrow({
    where: { id: Number(req.params.id) },
    include: { cuotas: { orderBy: { numero: 'asc' } }, costos: true },
  });
  const b = req.body;
  const empresaId = await idEmpresaUnica();
  const tipo = b.tipo || orig.tipo;
  const moneda = b.moneda || orig.moneda;
  const fechaInicio = fecha(b.fechaInicio) || new Date();
  const costosDirectos = orig.costos.filter((c) => c.tipo === 'DIRECTO' && c.estadoPago !== 'RECHAZADA');

  const nuevo = await prisma.proyecto.create({
    data: {
      empresaId,
      clienteId: num(b.clienteId) ?? orig.clienteId,
      nombre: (b.nombre || `${orig.nombre} (copia)`).trim(),
      tipo,
      valorTotal: num(b.valorTotal) ?? orig.valorTotal,
      moneda,
      fechaInicio,
      fechaFin: tipo === 'RECURRENTE' ? null : fechaONull(b.fechaFin),
      margenObjetivo: num(b.margenObjetivo) ?? orig.margenObjetivo,
      numEpisodios: orig.numEpisodios,
      notas: orig.notas,
      estado: 'ACTIVO',
      cuotas: tipo === 'PROYECTO' && orig.cuotas.length
        ? { create: orig.cuotas.map((c) => ({ numero: c.numero, descripcion: c.descripcion, monto: c.monto, moneda: c.moneda, fechaVencimiento: fechaInicio })) }
        : undefined,
      costos: costosDirectos.length
        ? { create: costosDirectos.map((c) => ({ empresaId, colaboradorId: c.colaboradorId, descripcion: c.descripcion, monto: c.monto, moneda: c.moneda, tipo: 'DIRECTO', periodicidad: c.periodicidad, fecha: c.fecha })) }
        : undefined,
    },
  });
  emitirEvento('proyecto.creado', { proyectoId: nuevo.id });
  logDesdeReq(req, { accion: 'DUPLICAR', entidadTipo: 'PROYECTO', entidadId: nuevo.id, entidadNombre: nuevo.nombre, valorAntes: { origen: orig.nombre } });
  res.status(201).json({ id: nuevo.id });
}));

r.put('/:id', ah(async (req, res) => {
  const { clienteId, nombre, tipo, valorTotal, moneda, fechaInicio, fechaFin,
          margenObjetivo, numEpisodios, estado, notas } = req.body;
  const antes = await prisma.proyecto.findUnique({ where: { id: Number(req.params.id) } });
  const proyecto = await prisma.proyecto.update({
    where: { id: Number(req.params.id) },
    data: {
      clienteId: num(clienteId),
      nombre,
      tipo,
      valorTotal: num(valorTotal),
      moneda,
      fechaInicio: fecha(fechaInicio),
      fechaFin: tipo === 'RECURRENTE' ? null : fechaONull(fechaFin),
      margenObjetivo: num(margenObjetivo) || null,
      numEpisodios: num(numEpisodios) || null,
      estado,
      notas,
    },
  });
  const diff = diffCampos(antes, proyecto, CAMPOS_PROYECTO);
  logDesdeReq(req, { accion: 'EDITAR', entidadTipo: 'PROYECTO', entidadId: proyecto.id, entidadNombre: proyecto.nombre, valorAntes: diff?.antes, valorDespues: diff?.despues });

  // Si el proyecto pasó a tipo PROYECTO con fecha de fin, se eliminan las cuotas
  // pendientes posteriores a esa fecha (ya no aplican al tener un cierre definido).
  let cuotasEliminadas = 0;
  if (tipo === 'PROYECTO' && fechaFin) {
    const r = await prisma.cuotaPago.deleteMany({
      where: {
        proyectoId: proyecto.id,
        estado: 'PENDIENTE',
        fechaVencimiento: { gt: fecha(fechaFin) },
      },
    });
    cuotasEliminadas = r.count;
  }
  // Proyecto entregado (TORO Backoffice a1): la regla proyecto-terminado-cxc
  // crea la cuenta por el saldo que aún no tenga cuenta.
  if (antes?.estado !== 'TERMINADO' && proyecto.estado === 'TERMINADO' && proyecto.tipo === 'PROYECTO') {
    emitirEvento('proyecto.terminado', { proyectoId: proyecto.id });
  }
  // Fee reactivado (PAUSADO → ACTIVO): no cobrar de golpe los meses en pausa
  if (antes?.estado === 'PAUSADO' && proyecto.estado === 'ACTIVO' && proyecto.tipo === 'RECURRENTE' && proyecto.proximoCobro) {
    const proximoCobro = proximoAlReactivar(proyecto, { ahora: ahoraGT() });
    if (proximoCobro.getTime() !== new Date(proyecto.proximoCobro).getTime()) {
      await prisma.proyecto.update({ where: { id: proyecto.id }, data: { proximoCobro } });
    }
  }
  res.json({ ...proyecto, ok: true, cuotasEliminadas });
}));

r.delete('/:id', ah(async (req, res) => {
  const antes = await prisma.proyecto.findUnique({ where: { id: Number(req.params.id) } });
  await softDelete('proyecto', req.params.id, req.usuario);
  logDesdeReq(req, { accion: 'ELIMINAR', entidadTipo: 'PROYECTO', entidadId: Number(req.params.id), entidadNombre: antes?.nombre });
  res.json({ ok: true });
}));

export default r;
