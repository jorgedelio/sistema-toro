// Registro central de reglas activas. Agregar una automatización nueva =
// crear su archivo acá y sumarla a la lista (y registrar su acción si es nueva).
import '../acciones/index.js'; // asegura el registry de acciones poblado primero
import { registrarRegla } from '../registry.js';
import recordatorioCotizacion from './recordatorio-cotizacion.js';
import programarRecordatorioCotizacion from './programar-recordatorio-cotizacion.js';
import finProyecto from './fin-proyecto.js';
import cajaUmbral from './caja-umbral.js';
import facturaVencida from './factura-vencida.js';
import recurrenteCero from './recurrente-cero.js';
import clientesDormidos from './clientes-dormidos.js';
import facturaPagada from './factura-pagada.js';
import proyectoCreado from './proyecto-creado.js';
import resumenSemanal from './resumen-semanal.js';
import backupDiario from './backup-diario.js';
import cuotasRecurrentes from './cuotas-recurrentes.js';
import limpiarLogs from './limpiar-logs.js';
import recordatorioCobro from './recordatorio-cobro.js';
import cicloFinanciero from './ciclo-financiero.js';
import feeRecurrente from './fee-recurrente.js';
import proyectoTerminadoCxc from './proyecto-terminado-cxc.js';
import clienteMoroso from './cliente-moroso.js';
import autoAprobar from './auto-aprobar.js';
import pedirFactura from './pedir-factura.js';
import gastosFijos from './gastos-fijos.js';
import conciliacionBancaria from './conciliacion-bancaria.js';
import flujoCaja from './flujo-caja-8-semanas.js';

export const REGLAS = [
  recordatorioCotizacion,
  programarRecordatorioCotizacion,
  finProyecto,
  cajaUmbral,
  facturaVencida,
  recurrenteCero,
  clientesDormidos,
  facturaPagada,
  proyectoCreado,
  resumenSemanal,
  backupDiario,
  cuotasRecurrentes,
  limpiarLogs,
  // Finanzas (TORO Backoffice): el ciclo corre las demás en el orden F1
  feeRecurrente,
  proyectoTerminadoCxc,
  recordatorioCobro,
  clienteMoroso,
  autoAprobar,
  pedirFactura,
  gastosFijos,
  conciliacionBancaria,
  flujoCaja,
  cicloFinanciero,
];

for (const regla of REGLAS) registrarRegla(regla);
