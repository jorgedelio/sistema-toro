// Regla: purga mensual de LogActividad (>6 meses). periodo = mes GT.
import { TRIGGER, ACCION, claveMesGT } from '../types.js';

export default {
  key: 'limpiar-logs',
  trigger: TRIGGER.CRON,
  cron: '0 12 1 * *', // día 1, 12:00 UTC (horario previo)
  accion: ACCION.LIMPIAR_LOGS,
  entidadTipo: 'SISTEMA',

  async evaluar({ ahora }) {
    return [{ entidadId: 'logs', periodo: claveMesGT(ahora), entidadNombre: 'Limpieza de logs' }];
  },
};
