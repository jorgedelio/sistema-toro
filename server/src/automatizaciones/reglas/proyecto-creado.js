// Regla: email inmediato al crearse un proyecto (creación directa o duplicado).
// Paridad con notificarProyectoCreado. Nota: los proyectos creados por el kanban
// (cierre ganado) NO emitían este correo antes, y siguen sin emitirlo — el evento
// solo se dispara desde los call sites previos de routes/proyectos.js.
import { TRIGGER, ACCION } from '../types.js';
import { Q, fechaLarga } from '../../services/notificaciones.js';

export default {
  key: 'proyecto-creado',
  nombre: 'Aviso de proyecto nuevo',
  descripcion: 'Avisa al equipo por correo cuando se crea un proyecto.',
  grupo: 'ventas',
  trigger: TRIGGER.DB_EVENT,
  evento: 'proyecto.creado',
  accion: ACCION.ENVIAR_EMAIL,
  idempotente: false, // la creación ocurre una sola vez por definición
  entidadTipo: 'PROYECTO',

  async evaluar({ db, payload }) {
    const p = await db.proyecto.findUnique({
      where: { id: Number(payload?.proyectoId) },
      include: { cliente: true },
    });
    if (!p) return [];
    return [{
      entidadId: String(p.id),
      periodo: 'evento',
      empresaId: p.empresaId,
      entidadNombre: p.nombre,
      payload: {
        tipoEvento: 'proyectoCreado',
        subject: `🎉 Nuevo proyecto: ${p.nombre} — ${Q(p.valorTotal, p.moneda)}`,
        titulo: 'Nuevo proyecto creado',
        subtitulo: `Se creó un nuevo proyecto para ${p.cliente.nombre}.`,
        items: [
          { icono: '📁', texto: 'Proyecto', valor: p.nombre },
          { icono: '🏢', texto: 'Cliente', valor: p.cliente.nombre },
          { icono: '💰', texto: 'Valor', valor: `${Q(p.valorTotal, p.moneda)}${p.tipo === 'RECURRENTE' ? '/mes' : ''}` },
          { icono: '📅', texto: 'Inicio', valor: fechaLarga(p.fechaInicio) },
          { icono: '🏁', texto: 'Fin', valor: p.fechaFin ? fechaLarga(p.fechaFin) : 'Recurrente' },
        ],
        cta_texto: 'Ver proyecto', cta_url: `/proyectos/${p.id}`,
      },
    }];
  },
};
