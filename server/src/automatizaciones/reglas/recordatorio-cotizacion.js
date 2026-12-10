// Regla: cotización enviada sin respuesta.
// Email en hitos de 5 y 10 días desde el envío (periodos "5"/"10" — antes: campo
// avisoSeguimiento, hoy congelado; dedupe en el ledger con backfill migrado).
// Campana: seguimiento por fecha objetivo persistida (Oportunidad.fechaRecordatorio,
// que programa la regla programar-recordatorio-cotizacion al emitirse el evento).
import { TRIGGER, ACCION, diasDesde, aReal } from '../types.js';
import { Q } from '../../services/notificaciones.js';

export default {
  key: 'recordatorio-cotizacion',
  nombre: 'Seguimiento de cotizaciones',
  descripcion: 'Avisa por correo a los 5 y 10 días de enviar una cotización sin respuesta.',
  grupo: 'ventas',
  trigger: TRIGGER.CRON,
  cron: '0 15 * * *', // 15:00 UTC = 09:00 GT (horario previo)
  accion: ACCION.ENVIAR_EMAIL,
  gateBarrido: true, // puede disparar en masa contra histórico → gate de deploy
  entidadTipo: 'COTIZACION',

  async configBase() {
    return { hitosDias: [5, 10] };
  },

  async evaluar({ db, ahora, config }) {
    const [hitoMenor, hitoMayor] = config.hitosDias || [5, 10];
    const cots = await db.cotizacion.findMany({
      where: { estado: 'ENVIADA', eliminado: false },
      include: { cliente: true, lineas: true },
    });
    const targets = [];
    for (const c of cots) {
      const dias = diasDesde(c.fecha, ahora);
      // Paridad: a los ≥10 días dispara el hito 10; entre 5 y 9, el hito 5.
      const hito = dias >= hitoMayor ? hitoMayor : dias >= hitoMenor ? hitoMenor : 0;
      if (!hito) continue;
      const total = c.lineas.reduce((s, l) => s + Number(l.cantidad) * Number(l.precioUnitario), 0);
      targets.push({
        entidadId: String(c.id),
        periodo: String(hito),
        empresaId: c.empresaId,
        entidadNombre: c.numero,
        payload: {
          tipoEvento: 'cotizacionSinRespuesta',
          subject: `📋 Cotización sin respuesta: ${c.cliente.nombre} — ${dias} días`,
          titulo: 'Cotización sin respuesta',
          subtitulo: `La cotización ${c.numero} de ${c.cliente.nombre} lleva ${dias} días sin respuesta.`,
          items: [
            { icono: '🏢', texto: 'Cliente', valor: c.cliente.nombre },
            { icono: '📄', texto: 'Cotización', valor: c.numero },
            { icono: '💵', texto: 'Monto', valor: Q(total, c.moneda) },
            { icono: '⏳', texto: 'Días sin respuesta', valor: `${dias} días` },
          ],
          cta_texto: 'Ver cotización', cta_url: `/cotizaciones/${c.id}`,
        },
      });
    }
    return targets;
  },

  async bell({ db, ahora }) {
    // fechaRecordatorio es un timestamp real (envío + 5 días exactos) → se compara
    // contra el instante real, no contra la fecha GT-normalizada.
    const recordatorios = await db.oportunidad.findMany({
      where: { etapa: 'COTIZACION_ENVIADA', fechaRecordatorio: { lte: aReal(ahora) }, eliminado: false },
      include: { cliente: true },
    });
    return recordatorios.map((o) => ({
      clave: `seguimiento_cotizacion:${o.id}`,
      tipo: 'seguimiento_cotizacion',
      nivel: 'aviso',
      mensaje: `Dar seguimiento a la cotización de "${o.nombre}" (${o.cliente.nombre}) — enviada hace 5+ días`,
      oportunidadId: o.id,
      empresaId: o.empresaId,
      clienteId: o.clienteId,
    }));
  },
};
