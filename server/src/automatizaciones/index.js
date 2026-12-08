// Punto de entrada del módulo de automatizaciones.
// Importarlo deja registradas todas las acciones y reglas.
import './reglas/index.js';

export { emitirEvento } from './eventos.js';
export { ejecutarRegla } from './motor.js';
export { obtenerRegla, listarReglas } from './registry.js';
export { sincronizarBell } from './acciones/notificar-bell.js';
export { TRIGGER, ACCION } from './types.js';
