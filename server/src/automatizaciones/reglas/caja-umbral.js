// Regla: caja disponible bajo el umbral configurable. Solo campana (paridad:
// nunca hubo email de caja). Reusa EXACTAMENTE kpis(), que ya consolida en GTQ
// convirtiendo los montos en USD con el tipo de cambio vigente —
// nunca se comparan monedas mezcladas. El umbral sigue viniendo de
// Configuracion; Automatizacion.config.umbralCaja es un override aditivo.
import { TRIGGER, ACCION } from '../types.js';
import { obtenerConfig } from '../../services/config.js';
import { kpis } from '../../services/reportes.js';
import { saldoBancos } from '../../services/tesoreria.js';

export default {
  key: 'caja-umbral',
  nombre: 'Caja bajo el mínimo',
  descripcion: 'Avisa en la campana cuando la caja disponible baja del umbral configurado.',
  grupo: 'finanzas',
  trigger: TRIGGER.MANUAL, // la campana se sincroniza on-read; no hay efecto one-shot
  accion: ACCION.REGISTRAR_LOG,
  entidadTipo: 'SISTEMA',

  async configBase() {
    const { umbralCaja } = await obtenerConfig();
    return { umbralCaja };
  },

  async evaluar() {
    return []; // sin efectos one-shot: la condición vive en bell()
  },

  async bell({ db, config, deps }) {
    const umbral = Number(config.umbralCaja) || 0;
    if (!(umbral > 0)) return [];
    // D9 (Fase 4): con saldo bancario capturado, la caja es la de los bancos;
    // sin él, la acumulada de reportes como antes.
    const bancos = deps?.bancos || (db?.cuentaBancaria ? await db.cuentaBancaria.findMany({ where: { eliminado: false } }) : []);
    const enBancos = bancos.length
      ? saldoBancos(bancos, Number(config.tipoCambio) || (await obtenerConfig()).tipoCambio)
      : { conSaldo: false };
    const caja = enBancos.conSaldo ? enBancos.banco : (await (deps?.kpis || kpis)({})).cajaAcumulada;
    if (caja < umbral) {
      return [{
        clave: 'caja_baja',
        tipo: 'caja_baja',
        nivel: 'critica',
        mensaje: `${enBancos.conSaldo ? 'El saldo en bancos' : 'La caja disponible'} (Q${caja.toLocaleString()}) está bajo el umbral objetivo (Q${umbral.toLocaleString()})`,
      }];
    }
    return [];
  },
};
