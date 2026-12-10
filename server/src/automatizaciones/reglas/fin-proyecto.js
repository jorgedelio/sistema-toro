// Regla: proyecto por terminar / vencido.
// TODO(v2): consolidar los hitos — hoy conviven DOS mecanismos con umbrales
// distintos por paridad exacta con el comportamiento previo:
//   - bell:  ≤30 días (crítica) / ≤60 días (aviso) + vencido (crítica)
//   - email: exactamente 7 y 30 días (periodos "email-7" / "email-30")
import { TRIGGER, ACCION, diasHasta } from '../types.js';
import { Q, fechaLarga } from '../../services/notificaciones.js';

export default {
  key: 'fin-proyecto',
  nombre: 'Proyectos por terminar',
  descripcion: 'Avisa en la campana y por correo cuando un proyecto está por terminar o ya venció.',
  grupo: 'ventas',
  trigger: TRIGGER.CRON,
  cron: '0 14 * * *', // 14:00 UTC = 08:00 GT (horario previo)
  accion: ACCION.ENVIAR_EMAIL,
  entidadTipo: 'PROYECTO',

  // Email en los hitos exactos de 7 y 30 días (paridad con revisarProyectosPorTerminar)
  async evaluar({ db, ahora }) {
    const proyectos = await db.proyecto.findMany({
      where: { estado: 'ACTIVO', fechaFin: { not: null }, eliminado: false },
      include: { cliente: true },
    });
    const targets = [];
    for (const p of proyectos) {
      const dias = diasHasta(p.fechaFin, ahora);
      if (dias !== 7 && dias !== 30) continue;
      targets.push({
        entidadId: String(p.id),
        periodo: `email-${dias}`,
        empresaId: p.empresaId,
        entidadNombre: p.nombre,
        payload: {
          tipoEvento: 'proyectoPorTerminar',
          subject: `⚠️ Proyecto por terminar: ${p.nombre}`,
          titulo: 'Proyecto por terminar',
          subtitulo: `El proyecto "${p.nombre}" de ${p.cliente.nombre} termina en ${dias} días.`,
          items: [
            { icono: '🏢', texto: 'Cliente', valor: p.cliente.nombre },
            { icono: '🏁', texto: 'Fecha de fin', valor: fechaLarga(p.fechaFin) },
            { icono: '⏳', texto: 'Días restantes', valor: `${dias} días` },
            { icono: '💸', texto: p.tipo === 'RECURRENTE' ? 'Ingreso mensual que se pierde' : 'Valor del proyecto', valor: `${Q(p.valorTotal, p.moneda)}${p.tipo === 'RECURRENTE' ? '/mes' : ''}` },
          ],
          cta_texto: 'Ver proyecto', cta_url: `/proyectos/${p.id}`,
        },
      });
    }
    return targets;
  },

  // Campana: vencido + por terminar a ≤30/≤60 (claves y niveles exactos previos)
  async bell({ db, ahora }) {
    const proyectos = await db.proyecto.findMany({
      where: { estado: 'ACTIVO', eliminado: false },
      include: { cliente: true },
    });
    const lista = [];
    for (const p of proyectos) {
      if (!p.fechaFin) continue;
      const dias = diasHasta(p.fechaFin, ahora);
      const base = { proyectoId: p.id, empresaId: p.empresaId, clienteId: p.clienteId };
      if (dias < 0) {
        lista.push({ clave: `proyecto_vencido:${p.id}`, tipo: 'proyecto_vencido', nivel: 'critica', mensaje: `El proyecto "${p.nombre}" (${p.cliente.nombre}) pasó su fecha de fin y sigue activo`, ...base });
      } else if (dias <= 30) {
        lista.push({ clave: `proyecto_por_terminar:${p.id}`, tipo: 'proyecto_por_terminar', nivel: 'critica', mensaje: `El proyecto "${p.nombre}" (${p.cliente.nombre}) termina en ${dias} días`, ...base });
      } else if (dias <= 60) {
        lista.push({ clave: `proyecto_por_terminar:${p.id}`, tipo: 'proyecto_por_terminar', nivel: 'aviso', mensaje: `El proyecto "${p.nombre}" (${p.cliente.nombre}) termina en ${dias} días`, ...base });
      }
    }
    return lista;
  },
};
