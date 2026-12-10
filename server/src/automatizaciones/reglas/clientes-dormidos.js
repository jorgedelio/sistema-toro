// Regla: lista de reactivación — clientes dormidos (90 días sin proyecto activo
// ni oportunidad reciente) + negocios perdidos. PARIDAD EXACTA: on-demand
// (trigger MANUAL), ventana de 90 días, sin cron. La consume routes/ia.js.
import { TRIGGER, ACCION } from '../types.js';

export default {
  key: 'clientes-dormidos',
  nombre: 'Clientes dormidos',
  descripcion: 'Arma la lista de clientes sin proyecto ni oportunidad en 90 días, para reactivarlos.',
  grupo: 'ventas',
  trigger: TRIGGER.MANUAL,
  accion: ACCION.LISTAR_DORMIDOS,
  idempotente: false, // listado de solo lectura: sin ledger
  entidadTipo: 'CLIENTE',

  async evaluar() {
    return [{ entidadId: 'listado', periodo: 'manual', entidadNombre: 'Clientes dormidos' }];
  },
};
