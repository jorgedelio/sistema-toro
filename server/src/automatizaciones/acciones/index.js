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
import prepararMensaje from './preparar-mensaje.js';
import ejecutarCiclo from './ejecutar-ciclo.js';
import generarFee from './generar-fee.js';
import crearCuenta from './crear-cuenta.js';
import aprobarGasto from './aprobar-gasto.js';
import pedirFactura from './pedir-factura.js';
import generarFijo from './generar-fijo.js';

registrarAccion(ACCION.ENVIAR_EMAIL, enviarEmail);
registrarAccion(ACCION.SINCRONIZAR_BELL, sincronizarBellAccion);
registrarAccion(ACCION.REGISTRAR_LOG, registrarLog);
registrarAccion(ACCION.GENERAR_BACKUP, generarBackup);
registrarAccion(ACCION.GENERAR_CUOTAS, generarCuotas);
registrarAccion(ACCION.LIMPIAR_LOGS, limpiarLogs);
registrarAccion(ACCION.PROGRAMAR_RECORDATORIO, programarRecordatorio);
registrarAccion(ACCION.LISTAR_DORMIDOS, listarDormidos);
registrarAccion(ACCION.PREPARAR_MENSAJE, prepararMensaje);
registrarAccion(ACCION.EJECUTAR_CICLO, ejecutarCiclo);
registrarAccion(ACCION.GENERAR_FEE, generarFee);
registrarAccion(ACCION.CREAR_CUENTA, crearCuenta);
registrarAccion(ACCION.APROBAR_GASTO, aprobarGasto);
registrarAccion(ACCION.PEDIR_FACTURA, pedirFactura);
registrarAccion(ACCION.GENERAR_FIJO, generarFijo);

export { sincronizarBell } from './notificar-bell.js';
