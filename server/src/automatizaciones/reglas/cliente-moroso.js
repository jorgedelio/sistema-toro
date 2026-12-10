// Regla a5 del TORO Backoffice: cliente moroso → «Pausar». La pausa se deriva
// al leer (services/pagos.js), así que la regla no escribe nada: solo aporta a
// la campana, que aparece al entrar en mora y se borra sola al saldar.
import { TRIGGER, ACCION, ahoraGT } from '../types.js';
import { clientesEnPausa, DIAS_PAUSA } from '../../services/pagos.js';

export default {
  key: 'cliente-moroso',
  nombre: 'Cliente moroso → «Pausar»',
  descripcion: `Marca «Pausar» al cliente con alguna cuenta vencida hace más de ${DIAS_PAUSA} días y avisa en la campana.`,
  grupo: 'finanzas',
  trigger: TRIGGER.MANUAL,
  accion: ACCION.REGISTRAR_LOG,
  entidadTipo: 'CLIENTE',

  async evaluar() {
    return [];
  },

  async bell({ db, ahora }) {
    const pausados = await clientesEnPausa(db, { ahora: ahora || ahoraGT() });
    return [...pausados.values()].map((c) => ({
      clave: `cliente_moroso_${c.id}`,
      tipo: 'cliente_moroso',
      nivel: 'critica',
      mensaje: `Pausar a ${c.nombre}: tiene una cuenta con ${c.diasMaximo} días vencida`,
      clienteId: c.id,
    }));
  },
};
