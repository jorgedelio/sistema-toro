// Regla a4 del TORO Backoffice: secuencia de recordatorios de cobro.
// Para cada cuenta con saldo, las etapas −3/0/+7/+15/+30 alcanzadas según los
// días de atraso. Prepara un mensaje SOLO para la última y marca todas en el
// ledger (F4): una cuenta descubierta tarde no recibe cinco mensajes de golpe.
// Nada se envía: el mensaje queda en Cobranza para copiar y enviar a mano.
// La corre el ciclo financiero (orden F1), no un cron propio.
import { TRIGGER, ACCION } from '../types.js';
import {
  REGLA_RECORDATORIO, periodoEtapa, cuentasAbiertas, etapasMarcadas, etapasPorPreparar,
  diasDeAtraso, textoRecordatorio, canalDeEtapa, etiquetaEtapa,
} from '../../services/mensajes.js';

export default {
  key: REGLA_RECORDATORIO,
  nombre: 'Recordatorios de cobro',
  descripcion: 'Prepara el recordatorio de cada cuenta 3 días antes y el día del vencimiento (correo) y a los 7, 15 y 30 días de vencida (WhatsApp y correo). Si una cuenta llega tarde, prepara solo la última etapa.',
  grupo: 'finanzas',
  trigger: TRIGGER.MANUAL,
  accion: ACCION.PREPARAR_MENSAJE,
  entidadTipo: 'FACTURA',

  async evaluar({ db, ahora }) {
    const cuentas = await cuentasAbiertas(db);
    const marcadas = await etapasMarcadas(db, cuentas.map((c) => c.id));
    const targets = [];
    for (const cuenta of cuentas) {
      const late = diasDeAtraso(cuenta.fechaVencimiento, ahora);
      const plan = etapasPorPreparar(late, marcadas.get(cuenta.id));
      if (!plan) continue;
      // Primero las marcas: si el mensaje falla, la próxima corrida lo reintenta;
      // al revés, una marca perdida dejaría la secuencia mal pintada para siempre.
      for (const etapa of plan.marcar) {
        targets.push({ entidadId: String(cuenta.id), periodo: periodoEtapa(etapa), payload: { soloMarcar: true } });
      }
      const etapa = plan.preparar;
      targets.push({
        entidadId: String(cuenta.id),
        periodo: periodoEtapa(etapa),
        entidadNombre: `Recordatorio para ${cuenta.cliente.nombre} por la cuenta N.º ${cuenta.id} (${etiquetaEtapa(etapa)})`,
        payload: {
          mensaje: {
            tipo: 'RECORDATORIO',
            entidadTipo: 'FACTURA',
            entidadId: cuenta.id,
            clienteId: cuenta.cliente.id,
            para: cuenta.cliente.nombre,
            canal: canalDeEtapa(etapa),
            etapa: String(etapa),
            texto: textoRecordatorio({ cliente: cuenta.cliente, cuenta, late }),
            creadoPor: 'Sistema',
          },
        },
      });
    }
    return targets;
  },

  // Contador de la pantalla: mensajes preparados por la regla (el ledger
  // también guarda las etapas solo marcadas, que no son acciones).
  async contar({ db }) {
    return db.mensajePreparado.count({ where: { tipo: 'RECORDATORIO', eliminado: false } });
  },
};
