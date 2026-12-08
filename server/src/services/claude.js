import Anthropic from '@anthropic-ai/sdk';
import { prisma } from '../db.js';
import { kpis, trayectoriaMensual, utilidadPorProyecto } from './reportes.js';
import { calcularImpuestos } from './fiscal.js';

const MODELO = 'claude-sonnet-4-6';

export const iaDisponible = () => !!process.env.ANTHROPIC_API_KEY;

function cliente() {
  return new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
}

// ── Asistente de cotizaciones: brief en lenguaje natural → borrador estructurado ──
export async function generarCotizacionIA({ brief, empresaNombre }) {
  const respuesta = await cliente().messages.create({
    model: MODELO,
    max_tokens: 2000,
    system: `Eres el asistente comercial de un grupo de empresas guatemaltecas (Universo Podcast: producción de podcasts; Delio: agencia de contenido y RRSS; Guatecosas; Casa Delio: renta corta en USD).
Generas borradores de cotización a partir de un brief. Reglas:
- Los precios SIEMPRE incluyen IVA (12%). Precios en GTQ salvo que el brief pida USD.
- Desglosa el trabajo en líneas concretas de servicio con cantidad y precio unitario razonables para el mercado guatemalteco.
- Clasifica el ingreso como RECURRENTE (mensualidad sin fecha de fin) o PROYECTO (alcance cerrado).
${empresaNombre ? `- La cotización es de la empresa: ${empresaNombre}.` : ''}`,
    tools: [{
      name: 'borrador_cotizacion',
      description: 'Devuelve el borrador estructurado de la cotización',
      input_schema: {
        type: 'object',
        properties: {
          titulo: { type: 'string' },
          tipo: { type: 'string', enum: ['RECURRENTE', 'PROYECTO'] },
          moneda: { type: 'string', enum: ['GTQ', 'USD'] },
          lineas: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                descripcion: { type: 'string' },
                cantidad: { type: 'number' },
                precioUnitario: { type: 'number' },
              },
              required: ['descripcion', 'cantidad', 'precioUnitario'],
            },
          },
          notas: { type: 'string', description: 'Condiciones o aclaraciones sugeridas' },
        },
        required: ['titulo', 'tipo', 'moneda', 'lineas'],
      },
    }],
    tool_choice: { type: 'tool', name: 'borrador_cotizacion' },
    messages: [{ role: 'user', content: brief }],
  });

  const uso = respuesta.content.find((b) => b.type === 'tool_use');
  const borrador = uso.input;
  const total = borrador.lineas.reduce((s, l) => s + l.cantidad * l.precioUnitario, 0);
  return { ...borrador, total, impuestos: calcularImpuestos(total) };
}

// ── BI conversacional: tool use con consultas predefinidas (el modelo nunca escribe SQL) ──
const HERRAMIENTAS_BI = [
  { name: 'obtener_kpis', description: 'KPIs actuales: facturación, MRR, utilidad, clientes activos, caja, meses de colchón, conversión de ventas', input_schema: { type: 'object', properties: {} } },
  { name: 'trayectoria_mensual', description: 'Ingreso y utilidad proyectados por mes del año (separado en recurrente y proyecto)', input_schema: { type: 'object', properties: { anio: { type: 'number' } } } },
  { name: 'utilidad_proyectos', description: 'Utilidad detallada por proyecto: ingreso, impuestos, costos directos, overhead, margen', input_schema: { type: 'object', properties: {} } },
  { name: 'listar_clientes', description: 'Lista de clientes con empresa y estado', input_schema: { type: 'object', properties: {} } },
  { name: 'listar_oportunidades', description: 'Pipeline de ventas: oportunidades con etapa, valor y probabilidad', input_schema: { type: 'object', properties: {} } },
  { name: 'cuotas_pendientes', description: 'Facturas/cuotas pendientes y vencidas con fechas y montos', input_schema: { type: 'object', properties: {} } },
];

async function ejecutarHerramientaBI(nombre, input) {
  switch (nombre) {
    case 'obtener_kpis': return kpis({});
    case 'trayectoria_mensual': return trayectoriaMensual({ anio: input.anio || new Date().getFullYear() });
    case 'utilidad_proyectos': return utilidadPorProyecto({});
    case 'listar_clientes':
      return prisma.cliente.findMany({ include: { empresa: { select: { nombre: true } } }, take: 200 });
    case 'listar_oportunidades':
      return prisma.oportunidad.findMany({ include: { cliente: { select: { nombre: true } }, empresa: { select: { nombre: true } } }, take: 200 });
    case 'cuotas_pendientes':
      return prisma.cuotaPago.findMany({
        where: { estado: 'PENDIENTE' },
        include: { proyecto: { select: { nombre: true, cliente: { select: { nombre: true } } } } },
        orderBy: { fechaVencimiento: 'asc' },
        take: 200,
      });
    default: return { error: 'Herramienta desconocida' };
  }
}

export async function responderBI({ pregunta, historial = [] }) {
  const c = cliente();
  const messages = [...historial, { role: 'user', content: pregunta }];
  const system = `Eres el analista de negocio del Sistema de Gestión Delio (4 empresas guatemaltecas). Hoy es ${new Date().toLocaleDateString('es-GT')}.
Responde en español, conciso y con números concretos (los montos consolidados están en GTQ). Usa las herramientas para consultar datos reales antes de responder; no inventes cifras.`;

  for (let i = 0; i < 6; i++) {
    const respuesta = await c.messages.create({
      model: MODELO, max_tokens: 1500, system, tools: HERRAMIENTAS_BI, messages,
    });
    if (respuesta.stop_reason !== 'tool_use') {
      const texto = respuesta.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
      return { respuesta: texto };
    }
    messages.push({ role: 'assistant', content: respuesta.content });
    const resultados = [];
    for (const bloque of respuesta.content) {
      if (bloque.type !== 'tool_use') continue;
      const datos = await ejecutarHerramientaBI(bloque.name, bloque.input || {});
      resultados.push({ type: 'tool_result', tool_use_id: bloque.id, content: JSON.stringify(datos) });
    }
    messages.push({ role: 'user', content: resultados });
  }
  return { respuesta: 'No pude completar el análisis, intenta con una pregunta más específica.' };
}

// ── Prospección: clientes dormidos y negocios perdidos a reactivar ──
export async function clientesDormidos() {
  const hace90 = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  const clientes = await prisma.cliente.findMany({
    where: { activo: true },
    include: {
      empresa: { select: { nombre: true } },
      proyectos: { orderBy: { fechaInicio: 'desc' }, take: 1, include: { cuotas: { where: { estado: 'PAGADA' } } } },
      oportunidades: { orderBy: { fechaCreacion: 'desc' }, take: 1 },
    },
  });
  const dormidos = clientes.filter((c) => {
    const proyectoActivo = c.proyectos[0] && c.proyectos[0].estado === 'ACTIVO';
    const oportunidadReciente = c.oportunidades[0] && new Date(c.oportunidades[0].fechaCreacion) > hace90;
    return !proyectoActivo && !oportunidadReciente;
  });
  const perdidas = await prisma.oportunidad.findMany({
    where: { enReactivacion: true },
    include: { cliente: { select: { nombre: true } }, empresa: { select: { nombre: true } } },
  });
  return { dormidos, perdidas };
}

export async function sugerirProspeccion() {
  const { dormidos, perdidas } = await clientesDormidos();
  const contexto = {
    clientesDormidos: dormidos.map((c) => ({
      nombre: c.nombre, empresa: c.empresa.nombre,
      ultimoProyecto: c.proyectos[0] ? { nombre: c.proyectos[0].nombre, estado: c.proyectos[0].estado, fin: c.proyectos[0].fechaFin } : null,
    })),
    negociosPerdidos: perdidas.map((o) => ({ nombre: o.nombre, cliente: o.cliente.nombre, motivo: o.motivoPerdida, valor: Number(o.valorEstimado) })),
  };
  const respuesta = await cliente().messages.create({
    model: MODELO,
    max_tokens: 1500,
    system: 'Eres asesor comercial de un grupo de empresas guatemaltecas de medios y contenido. Con la lista de clientes dormidos y negocios perdidos, sugiere en español a quién reactivar primero, con qué propuesta concreta y por qué. Sé práctico y breve.',
    messages: [{ role: 'user', content: JSON.stringify(contexto) }],
  });
  return {
    sugerencias: respuesta.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n'),
    ...contexto,
  };
}
