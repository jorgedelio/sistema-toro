import { prisma } from '../db.js';
import { redondear } from './fiscal.js';

const DIA = 24 * 60 * 60 * 1000;

export function totalCotizacion(cotizacion) {
  return redondear(
    (cotizacion.lineas || []).reduce((s, l) => s + Number(l.cantidad) * Number(l.precioUnitario), 0)
  );
}

// Crea un proyecto desde una oportunidad ganada o una cotización aceptada.
// Plan de pagos por defecto para tipo PROYECTO: 50% anticipo a 7 días y 50% contra
// entrega a 37 días (editable después). Los RECURRENTES generan mensualidades solas.
export async function crearProyectoDesde({ oportunidad, cotizacion }) {
  const fuente = cotizacion || oportunidad;
  const hoy = new Date();
  const tipo = fuente.tipo || 'PROYECTO';
  const valor = cotizacion ? totalCotizacion(cotizacion) : Number(oportunidad.valorEstimado);
  const fechaFin = tipo === 'RECURRENTE'
    ? null
    : (oportunidad?.fechaCierreEstimada ? new Date(oportunidad.fechaCierreEstimada) : new Date(hoy.getTime() + 90 * DIA));

  return prisma.proyecto.create({
    data: {
      empresaId: fuente.empresaId,
      clienteId: fuente.clienteId,
      cotizacionId: cotizacion?.id || null,
      oportunidadId: oportunidad?.id || cotizacion?.oportunidadId || null,
      nombre: cotizacion ? `Proyecto — Cotización ${cotizacion.numero}` : oportunidad.nombre,
      tipo,
      valorTotal: valor,
      moneda: fuente.moneda,
      fechaInicio: hoy,
      fechaFin,
      cuotas: tipo === 'PROYECTO'
        ? {
            create: [
              { numero: 1, descripcion: 'Anticipo 50%', monto: redondear(valor / 2), moneda: fuente.moneda, fechaVencimiento: new Date(hoy.getTime() + 7 * DIA) },
              { numero: 2, descripcion: 'Saldo 50%', monto: redondear(valor - valor / 2), moneda: fuente.moneda, fechaVencimiento: new Date(hoy.getTime() + 37 * DIA) },
            ],
          }
        : undefined,
    },
    include: { cuotas: true },
  });
}

// Efectos secundarios al mover una tarjeta del kanban de ventas
export async function alMoverOportunidad(oportunidad, nuevaEtapa, datos = {}) {
  const resultado = { ofrecerCotizacion: false, proyectoCreado: null };
  const hoy = new Date();

  if (nuevaEtapa === 'HACIENDO_COTIZACION') {
    resultado.ofrecerCotizacion = true;
  }

  if (nuevaEtapa === 'COTIZACION_ENVIADA') {
    await prisma.cotizacion.updateMany({
      where: { oportunidadId: oportunidad.id, estado: 'BORRADOR' },
      data: { estado: 'ENVIADA' },
    });
    // El recordatorio (+5 días) lo programa la regla programar-recordatorio-cotizacion.
    // forzar=true: mover de nuevo la tarjeta reinicia la ventana (comportamiento previo).
    const { emitirEvento } = await import('../automatizaciones/index.js');
    await emitirEvento('cotizacion.enviada', { oportunidadId: oportunidad.id, forzar: true });
  }

  if (nuevaEtapa === 'CIERRE_GANADO') {
    const existente = await prisma.proyecto.findFirst({ where: { oportunidadId: oportunidad.id } });
    if (!existente) {
      const cotizacion = await prisma.cotizacion.findFirst({
        where: { oportunidadId: oportunidad.id, estado: { in: ['ENVIADA', 'ACEPTADA', 'BORRADOR'] } },
        orderBy: { fecha: 'desc' },
        include: { lineas: true },
      });
      if (cotizacion) {
        await prisma.cotizacion.update({ where: { id: cotizacion.id }, data: { estado: 'ACEPTADA' } });
        // TODO(automatizaciones): emitir aquí `cotizacion.aceptada` cuando exista
        // una regla DB_EVENT que lo consuma.
      }
      resultado.proyectoCreado = await crearProyectoDesde({ oportunidad, cotizacion });
    }
    await prisma.oportunidad.update({
      where: { id: oportunidad.id },
      data: { fechaCierre: hoy, probabilidad: 100, fechaRecordatorio: null },
    });
  }

  if (nuevaEtapa === 'CIERRE_PERDIDO') {
    await prisma.oportunidad.update({
      where: { id: oportunidad.id },
      data: {
        fechaCierre: hoy,
        probabilidad: 0,
        motivoPerdida: datos.motivoPerdida || 'Sin motivo registrado',
        enReactivacion: true,
        fechaRecordatorio: null,
      },
    });
    await prisma.cotizacion.updateMany({
      where: { oportunidadId: oportunidad.id, estado: { in: ['BORRADOR', 'ENVIADA'] } },
      data: { estado: 'RECHAZADA' },
    });
  }

  return resultado;
}
