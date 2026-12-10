// Regla: auto-generación de cuotas de proyectos RECURRENTES (vencimiento último
// día REAL del mes en zona GT, envío 5 días antes). Ya existía en
// services/recurrentes.js y sigue invocándose también al arrancar el server y
// on-demand (paridad); este barrido nocturno garantiza que corra aunque nadie
// abra el sistema. idempotente:false: la función ya es idempotente por su
// propio @@unique(proyectoId, periodo).
import { TRIGGER, ACCION, claveDiaGT } from '../types.js';

export default {
  key: 'cuotas-recurrentes',
  nombre: 'Cuotas de proyectos recurrentes',
  descripcion: 'Genera cada mes las cuotas de los proyectos recurrentes.',
  grupo: 'finanzas',
  trigger: TRIGGER.CRON,
  cron: '30 8 * * *', // 08:30 UTC = 02:30 GT, tras el backup
  accion: ACCION.GENERAR_CUOTAS,
  idempotente: false,
  entidadTipo: 'SISTEMA',

  async evaluar({ ahora }) {
    return [{ entidadId: 'cuotas', periodo: claveDiaGT(ahora), entidadNombre: 'Cuotas recurrentes' }];
  },
};
