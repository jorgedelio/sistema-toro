// Tools operativas: proyectos, producción y cuotas/facturas.
// Estado de cuota derivado con la misma regla del sistema (VENCIDA = PENDIENTE
// con vencimiento pasado; no se almacena).
import { utilidadDeProyecto } from '../../services/reportes.js';

export const proyectos = {
  name: 'proyectos',
  objeto: 'proyecto',
  description: 'Proyectos con cliente, empresa, tipo (RECURRENTE = mensualidad / PROYECTO = alcance cerrado), valor, fechas y estado (ACTIVO, PAUSADO, TERMINADO). Con detalleId devuelve además el desglose financiero de ese proyecto (ingreso, IVA, ISR, costos, utilidad).',
  inputSchema: {
    type: 'object',
    properties: {
      estado: { type: 'string', enum: ['ACTIVO', 'PAUSADO', 'TERMINADO'], description: 'Filtrar por estado (opcional)' },
      tipo: { type: 'string', enum: ['RECURRENTE', 'PROYECTO'], description: 'Filtrar por tipo (opcional)' },
      detalleId: { type: 'number', description: 'id de un proyecto para incluir su desglose financiero (opcional)' },
    },
  },
  async execute({ estado, tipo, detalleId }, { db }) {
    if (detalleId) {
      const p = await db.proyecto.findFirst({
        where: { id: detalleId },
        include: { cliente: { select: { nombre: true } }, empresa: { select: { nombre: true } }, cuotas: true, costos: true },
      });
      if (!p) return { error: 'Proyecto no encontrado (o fuera de tu alcance)' };
      return { ...p, utilidad: await utilidadDeProyecto(p) };
    }
    return db.proyecto.findMany({
      where: { ...(estado ? { estado } : {}), ...(tipo ? { tipo } : {}) },
      include: { cliente: { select: { nombre: true } }, empresa: { select: { nombre: true } } },
      orderBy: { fechaInicio: 'desc' },
      take: 200,
    });
  },
};

export const produccion = {
  name: 'estado_produccion',
  objeto: 'produccion',
  description: 'Estado de producción: unidades de trabajo (episodios/entregables) con su etapa (GRABACION, EDICION_AUDIO, DISENO_PORTADA, EDICION_VIDEO, PUBLICACION), fecha de entrega, colaboradores asignados y proyecto.',
  inputSchema: {
    type: 'object',
    properties: {
      proyectoId: { type: 'number', description: 'Limitar a un proyecto (opcional)' },
    },
  },
  async execute({ proyectoId }, { db }) {
    return db.unidadProduccion.findMany({
      where: proyectoId ? { proyectoId } : {},
      include: {
        proyecto: { select: { nombre: true, cliente: { select: { nombre: true } } } },
        asignaciones: { include: { colaborador: { select: { nombre: true } } } },
      },
      orderBy: [{ etapa: 'asc' }, { posicion: 'asc' }],
      take: 300,
    });
  },
};

export const cuotas = {
  name: 'cuotas',
  objeto: 'cuotaPago',
  description: 'Cuotas/facturas del plan de pagos con proyecto y cliente. Estado derivado: PENDIENTE, ENVIADA, VENCIDA (pendiente con vencimiento pasado) o PAGADA. Filtrable por estado y rango de vencimiento.',
  inputSchema: {
    type: 'object',
    properties: {
      estado: { type: 'string', enum: ['PENDIENTE', 'ENVIADA', 'VENCIDA', 'PAGADA'], description: 'Filtrar por estado derivado (opcional)' },
      desde: { type: 'string', description: 'Vencimiento desde YYYY-MM-DD (opcional)' },
      hasta: { type: 'string', description: 'Vencimiento hasta YYYY-MM-DD (opcional)' },
    },
  },
  async execute({ estado, desde, hasta }, { db }) {
    const ahora = new Date();
    const where = {
      ...(desde || hasta ? { fechaVencimiento: { ...(desde ? { gte: new Date(desde) } : {}), ...(hasta ? { lte: new Date(hasta) } : {}) } } : {}),
      // VENCIDA no se almacena: se deriva de PENDIENTE + fecha pasada
      ...(estado === 'VENCIDA' ? { estado: 'PENDIENTE', fechaVencimiento: { ...(desde ? { gte: new Date(desde) } : {}), lt: ahora } }
        : estado ? { estado } : {}),
    };
    const lista = await db.cuotaPago.findMany({
      where,
      include: { proyecto: { select: { nombre: true, cliente: { select: { nombre: true } }, empresa: { select: { nombre: true } } } } },
      orderBy: { fechaVencimiento: 'asc' },
      take: 300,
    });
    return lista.map((c) => ({
      id: c.id, descripcion: c.descripcion, monto: c.monto, moneda: c.moneda,
      fechaVencimiento: c.fechaVencimiento, fechaPago: c.fechaPago, numeroFactura: c.numeroFactura,
      estado: c.estado === 'PAGADA' ? 'PAGADA' : c.estado === 'ENVIADA' ? 'ENVIADA'
        : new Date(c.fechaVencimiento) < ahora ? 'VENCIDA' : 'PENDIENTE',
      proyecto: c.proyecto?.nombre, cliente: c.proyecto?.cliente?.nombre, empresa: c.proyecto?.empresa?.nombre,
    }));
  },
};

export const TOOLS_OPERATIVAS = [proyectos, produccion, cuotas];
