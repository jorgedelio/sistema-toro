// Registro central de acciones: importar este módulo deja el registry poblado.
import { registrarAccion } from '../registry.js';
import { ACCION } from '../types.js';
import enviarEmail from './enviar-email.js';
import sincronizarBellAccion from './notificar-bell.js';
import registrarLog from './registrar-log.js';
import generarBackup from './generar-backup.js';
import generarCuotas from './generar-cuotas.js';
import limpiarLogs from './limpiar-logs.js';
import programarRecordatorio from './programar-recordatorio.js';
import listarDormidos from './listar-dormidos.js';

registrarAccion(ACCION.ENVIAR_EMAIL, enviarEmail);
registrarAccion(ACCION.SINCRONIZAR_BELL, sincronizarBellAccion);
registrarAccion(ACCION.REGISTRAR_LOG, registrarLog);
registrarAccion(ACCION.GENERAR_BACKUP, generarBackup);
registrarAccion(ACCION.GENERAR_CUOTAS, generarCuotas);
registrarAccion(ACCION.LIMPIAR_LOGS, limpiarLogs);
registrarAccion(ACCION.PROGRAMAR_RECORDATORIO, programarRecordatorio);
registrarAccion(ACCION.LISTAR_DORMIDOS, listarDormidos);

export { sincronizarBell } from './notificar-bell.js';
