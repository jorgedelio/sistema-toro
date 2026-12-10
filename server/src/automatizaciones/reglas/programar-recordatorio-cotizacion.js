// Regla: al enviarse una cotización, programar la fecha objetivo del recordatorio
// (T + diasRecordatorio, default 5) persistida en Oportunidad.fechaRecordatorio.
// El barrido y la campana la consumen después — sin jobs por registro ni polling.
import { TRIGGER, ACCION } from '../types.js';

export default {
  key: 'programar-recordatorio-cotizacion',
  nombre: 'Programar seguimiento de cotización',
  descripcion: 'Al enviar una cotización, agenda la fecha de su recordatorio.',
  grupo: 'ventas',
  trigger: TRIGGER.DB_EVENT,
  evento: 'cotizacion.enviada',
  accion: ACCION.PROGRAMAR_RECORDATORIO,
  idempotente: false, // re-enviar desde el kanban reinicia la ventana (paridad)
  entidadTipo: 'OPORTUNIDAD',

  async configBase() {
    return { diasRecordatorio: 5 };
  },

  async evaluar({ payload }) {
    if (!payload?.oportunidadId) return [];
    return [{
      entidadId: String(payload.oportunidadId),
      periodo: 'evento',
      payload: { oportunidadId: payload.oportunidadId, forzar: !!payload.forzar },
    }];
  },
};
