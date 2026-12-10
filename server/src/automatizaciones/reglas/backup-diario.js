// Regla: backup diario de la base a R2 + alerta si falla o está viejo.
// periodo = día GT: correr el barrido dos veces el mismo día no duplica el
// backup exitoso; un FAILED permite reintentar ese mismo día.
import { TRIGGER, ACCION, claveDiaGT } from '../types.js';

export default {
  key: 'backup-diario',
  nombre: 'Respaldo diario',
  descripcion: 'Respalda la base cada madrugada y avisa si el respaldo falla o está viejo.',
  grupo: 'sistema',
  trigger: TRIGGER.CRON,
  cron: '0 8 * * *', // 08:00 UTC = 02:00 GT (horario previo)
  accion: ACCION.GENERAR_BACKUP,
  entidadTipo: 'SISTEMA',

  async evaluar({ ahora }) {
    return [{ entidadId: 'backup', periodo: claveDiaGT(ahora), entidadNombre: 'Backup diario' }];
  },
};
