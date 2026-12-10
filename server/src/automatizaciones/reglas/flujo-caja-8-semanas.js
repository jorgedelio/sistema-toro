// Regla a8 del TORO Backoffice: si alguna de las 8 semanas proyectadas queda
// bajo el mínimo de caja y no hay otra alerta de flujo abierta (F15), crea
// una; se queda hasta que Gerencia la resuelve. Sin saldo bancario capturado
// no hay proyección (el saldo inicial sería un cero inventado).
import { TRIGGER, ACCION, claveDiaGT } from '../types.js';
import { REGLA_FLUJO, cargarFlujo } from '../../services/tesoreria.js';

export const TIPO_ALERTA_FLUJO = 'flujo_bajo_minimo';

export default {
  key: REGLA_FLUJO,
  nombre: 'Flujo de caja de 8 semanas',
  descripcion: 'Proyecta 8 semanas desde el saldo de los bancos y alerta a Gerencia si alguna baja del mínimo de caja (una alerta abierta a la vez).',
  grupo: 'finanzas',
  trigger: TRIGGER.MANUAL,
  accion: ACCION.CREAR_ALERTA,
  entidadTipo: 'SISTEMA',

  async evaluar({ db, ahora, deps }) {
    const abierta = await db.alerta.findFirst({ where: { tipo: TIPO_ALERTA_FLUJO, persistente: true, resuelta: false } });
    if (abierta) return [];
    const flujo = await (deps?.cargarFlujo || cargarFlujo)(db, { ahora, deps });
    if (!flujo.conSaldoBancario || !flujo.bajo) return [];
    const dia = claveDiaGT(ahora);
    return [{
      entidadId: 'flujo',
      periodo: dia,
      entidadNombre: 'Alerta de flujo para Gerencia',
      payload: { clave: `${TIPO_ALERTA_FLUJO}:${dia}`, tipo: TIPO_ALERTA_FLUJO, mensaje: flujo.bajo.mensaje },
    }];
  },

  async contar({ db }) {
    return db.alerta.count({ where: { tipo: TIPO_ALERTA_FLUJO } });
  },
};
