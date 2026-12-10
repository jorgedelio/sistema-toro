// Regla: email inmediato al registrarse el pago de una factura.
// Paridad con notificarFacturaPagada: cada transición a PAGADA notifica
// (deshacer y volver a pagar re-notifica), por eso idempotente:false.
import { TRIGGER, ACCION } from '../types.js';
import { Q, fechaLarga } from '../../services/notificaciones.js';

export default {
  key: 'factura-pagada',
  nombre: 'Aviso de cuenta pagada',
  descripcion: 'Avisa al equipo por correo cuando se salda una cuenta por cobrar.',
  grupo: 'finanzas',
  trigger: TRIGGER.DB_EVENT,
  evento: 'cuota.pagada',
  accion: ACCION.ENVIAR_EMAIL,
  idempotente: false,
  entidadTipo: 'FACTURA',

  async evaluar({ db, payload }) {
    const c = await db.cuotaPago.findUnique({
      where: { id: Number(payload?.cuotaId) },
      include: { proyecto: { include: { cliente: true } } },
    });
    if (!c || !c.proyecto) return [];
    const p = c.proyecto;
    return [{
      entidadId: String(c.id),
      periodo: 'evento',
      empresaId: p.empresaId,
      entidadNombre: c.descripcion || `Cuota ${c.numero}`,
      payload: {
        tipoEvento: 'facturaPagada',
        subject: `✅ Pago recibido: ${p.nombre} — ${Q(c.monto, c.moneda)}`,
        titulo: 'Pago recibido',
        subtitulo: `Se registró el pago de una factura de ${p.cliente.nombre}.`,
        items: [
          { icono: '📁', texto: 'Proyecto', valor: p.nombre },
          { icono: '🏢', texto: 'Cliente', valor: p.cliente.nombre },
          { icono: '💵', texto: 'Monto', valor: Q(c.monto, c.moneda) },
          { icono: '📅', texto: 'Fecha de pago', valor: fechaLarga(c.fechaPago) },
        ],
        cta_texto: 'Ver proyecto', cta_url: `/proyectos/${p.id}`,
      },
    }];
  },
};
