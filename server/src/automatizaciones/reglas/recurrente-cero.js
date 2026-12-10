// Regla: ingreso recurrente proyectado en cero (sin proyectos recurrentes activos).
// Independiente a propósito — clave y comportamiento previos intactos
// (renovacion-recurrente quedó fuera de scope; no se absorben entre sí).
import { TRIGGER, ACCION } from '../types.js';

export default {
  key: 'recurrente-cero',
  nombre: 'Sin ingreso recurrente',
  descripcion: 'Avisa en la campana si no hay proyectos recurrentes activos.',
  grupo: 'finanzas',
  trigger: TRIGGER.MANUAL, // solo campana
  accion: ACCION.REGISTRAR_LOG,
  entidadTipo: 'SISTEMA',

  async evaluar() {
    return [];
  },

  async bell({ db }) {
    const activos = await db.proyecto.count({
      where: { tipo: 'RECURRENTE', estado: 'ACTIVO', eliminado: false },
    });
    if (activos === 0) {
      return [{
        clave: 'recurrente_cero',
        tipo: 'recurrente_cero',
        nivel: 'critica',
        mensaje: 'El ingreso recurrente proyectado es cero: no hay proyectos recurrentes activos',
      }];
    }
    return [];
  },
};
