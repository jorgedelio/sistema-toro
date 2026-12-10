// Regla: factura (cuota) vencida sin pago.
// Email one-shot por cuota (periodo "unico" — antes: flag avisoVencidaEnviado,
// hoy congelado; el dedupe vive en el ledger, con backfill hecho en la migración).
// Campana: alerta agregada con el conteo (clave y mensaje previos exactos).
import { TRIGGER, ACCION, diasDesde } from '../types.js';
import { Q } from '../../services/notificaciones.js';

export default {
  key: 'factura-vencida',
  nombre: 'Aviso interno de cuenta vencida',
  descripcion: 'Avisa al equipo por correo, una vez, cuando una cuenta por cobrar vence sin pago.',
  grupo: 'finanzas',
  trigger: TRIGGER.CRON,
  cron: '0 14 * * *', // 14:00 UTC = 08:00 GT (horario previo)
  accion: ACCION.ENVIAR_EMAIL,
  gateBarrido: true, // puede disparar en masa contra histórico → gate de deploy
  entidadTipo: 'FACTURA',

  async evaluar({ db, ahora }) {
    const cuotas = await db.cuotaPago.findMany({
      where: { estado: 'PENDIENTE', fechaVencimiento: { lt: ahora }, eliminado: false },
      include: { proyecto: { include: { cliente: true } } },
    });
    const targets = [];
    for (const c of cuotas) {
      if (!c.proyecto) continue; // paridad: cuotas huérfanas se saltan
      const dias = diasDesde(c.fechaVencimiento, ahora);
      targets.push({
        entidadId: String(c.id),
        periodo: 'unico',
        empresaId: c.proyecto.empresaId,
        entidadNombre: c.descripcion || `Cuota ${c.numero}`,
        payload: {
          tipoEvento: 'facturaVencida',
          subject: `🔴 Factura vencida: ${c.proyecto.nombre} — ${Q(c.monto, c.moneda)}`,
          titulo: 'Factura vencida',
          subtitulo: `Una factura de ${c.proyecto.cliente.nombre} venció sin pago.`,
          items: [
            { icono: '📁', texto: 'Proyecto', valor: c.proyecto.nombre },
            { icono: '🏢', texto: 'Cliente', valor: c.proyecto.cliente.nombre },
            { icono: '💵', texto: 'Monto', valor: Q(c.monto, c.moneda) },
            { icono: '⏰', texto: 'Días de atraso', valor: `${dias} días` },
          ],
          cta_texto: 'Ver facturas', cta_url: '/facturas',
        },
      });
    }
    return targets;
  },

  async bell({ db, ahora }) {
    const vencidas = await db.cuotaPago.count({
      where: { estado: 'PENDIENTE', fechaVencimiento: { lt: ahora }, eliminado: false },
    });
    if (vencidas > 0) {
      return [{ clave: 'facturas_vencidas', tipo: 'facturas_vencidas', nivel: 'aviso', mensaje: `Hay ${vencidas} factura(s) vencida(s) sin cobrar` }];
    }
    return [];
  },
};
