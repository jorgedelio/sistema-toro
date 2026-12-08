// Tools comerciales: cotizaciones, pipeline y clientes dormidos.
// Reusan clientesDormidos() (90 días, la misma del Asistente IA) y
// totalCotizacion(); las queries van por dbLectura (solo lectura + scope ALS).
import { clientesDormidos } from '../../services/claude.js';
import { totalCotizacion } from '../../services/automatizaciones.js';

const DIA_MS = 24 * 60 * 60 * 1000;

export const cotizaciones = {
  name: 'cotizaciones',
  objeto: 'cotizacion',
  description: 'Cotizaciones con su total (GTQ/USD según su moneda), cliente y días desde la emisión. Filtrable por estado (BORRADOR, ENVIADA, ACEPTADA, RECHAZADA) o por días sin respuesta (solo aplica a ENVIADA: p. ej. sinRespuestaDias=14 → enviadas hace 14+ días sin aceptar/rechazar).',
  inputSchema: {
    type: 'object',
    properties: {
      estado: { type: 'string', enum: ['BORRADOR', 'ENVIADA', 'ACEPTADA', 'RECHAZADA'], description: 'Filtrar por estado (opcional)' },
      sinRespuestaDias: { type: 'number', description: 'Solo ENVIADAS con al menos N días sin respuesta (opcional)' },
    },
  },
  async execute({ estado, sinRespuestaDias }, { db }) {
    const where = sinRespuestaDias
      ? { estado: 'ENVIADA', fecha: { lte: new Date(Date.now() - sinRespuestaDias * DIA_MS) } }
      : estado ? { estado } : {};
    const lista = await db.cotizacion.findMany({
      where,
      include: { cliente: { select: { nombre: true } }, empresa: { select: { nombre: true } }, lineas: true },
      orderBy: { fecha: 'desc' },
      take: 200,
    });
    return lista.map((c) => ({
      id: c.id, numero: c.numero, estado: c.estado, moneda: c.moneda,
      cliente: c.cliente.nombre, empresa: c.empresa.nombre,
      proyectoNombre: c.proyectoNombre,
      fecha: c.fecha, diasDesdeEmision: Math.floor((Date.now() - new Date(c.fecha)) / DIA_MS),
      total: totalCotizacion(c),
    }));
  },
};

export const pipeline = {
  name: 'pipeline_oportunidades',
  objeto: 'oportunidad',
  description: 'Pipeline de ventas: oportunidades con etapa, valor estimado, probabilidad, cliente y empresa. Etapas: LEAD, CONTACTO_INICIAL, REUNION_AGENDADA, HACIENDO_COTIZACION, COTIZACION_ENVIADA, CIERRE_GANADO, CIERRE_PERDIDO.',
  inputSchema: {
    type: 'object',
    properties: {
      etapa: { type: 'string', description: 'Filtrar por etapa (opcional)' },
    },
  },
  async execute({ etapa }, { db }) {
    return db.oportunidad.findMany({
      where: etapa ? { etapa } : {},
      include: { cliente: { select: { nombre: true } }, empresa: { select: { nombre: true } } },
      orderBy: [{ etapa: 'asc' }, { posicion: 'asc' }],
      take: 200,
    });
  },
};

export const dormidos = {
  name: 'clientes_dormidos',
  objeto: 'cliente',
  description: 'Lista de reactivación: clientes dormidos (sin proyecto activo ni oportunidad en 90 días) y negocios perdidos marcados para reactivar.',
  inputSchema: { type: 'object', properties: {} },
  execute: () => clientesDormidos(),
};

export const TOOLS_COMERCIALES = [cotizaciones, pipeline, dormidos];
