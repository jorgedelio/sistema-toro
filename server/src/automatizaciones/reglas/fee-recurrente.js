// Regla a3 del TORO Backoffice: fees mensuales. Por cada fee activo genera las
// cuentas cuyo próximo cobro ya llegó (una por mes) y adelanta el próximo cobro.
// Solo con FINANZAS_CICLO_ENABLED (D1), también en la corrida manual: con el
// flag apagado los recurrentes siguen con las cuotas pregeneradas del año
// (cuotas-recurrentes) y generar acá duplicaría el mes.
//
// Ledger por (fee, mes): re-ejecutar el ciclo no duplica; además la cuota es
// única por (proyectoId, periodo).
import { TRIGGER, ACCION, claveDiaGT } from '../types.js';
import { cicloFinancieroHabilitado } from '../flags.js';
import { cargarFees, cuentasPendientesDeFee, wherePregeneradas } from '../../services/fees.js';
import { obtenerFinanzas } from '../../services/config.js';
import { formatoMonto } from '../../services/cuentasCobrar.js';

export default {
  key: 'fee-recurrente',
  nombre: 'Fees mensuales',
  descripcion: 'Genera la cuenta por cobrar de cada fee activo en su fecha, con el vencimiento según el crédito del cliente.',
  grupo: 'finanzas',
  trigger: TRIGGER.MANUAL, // la corre el ciclo financiero
  accion: ACCION.GENERAR_FEE,
  entidadTipo: 'PROYECTO',

  async evaluar({ db, ahora, deps }) {
    const habilitado = deps?.cicloHabilitado ?? cicloFinancieroHabilitado;
    if (!habilitado()) return [];
    const targets = [];

    // Transición D1: las cuotas futuras pregeneradas sin cobros van a la papelera
    const pregeneradas = await db.cuotaPago.findMany({ where: wherePregeneradas(ahora), select: { id: true, proyectoId: true, periodo: true } });
    if (pregeneradas.length) {
      targets.push({
        entidadId: 'pregeneradas', periodo: claveDiaGT(ahora),
        entidadNombre: `${pregeneradas.length} cuotas pregeneradas de meses futuros a la papelera`,
        payload: { tipo: 'retirar', ids: pregeneradas.map((c) => c.id) },
      });
    }

    const { diasCreditoDefault } = deps?.finanzas || await obtenerFinanzas();
    for (const fee of await cargarFees(db, { soloActivos: true })) {
      // Lo que se retira deja libre su mes
      for (const c of pregeneradas) if (c.proyectoId === fee.id) fee.periodosVivos.delete(c.periodo);
      for (const cuenta of cuentasPendientesDeFee(fee, { ahora, periodosVivos: fee.periodosVivos, diasCreditoDefault })) {
        targets.push({
          entidadId: String(fee.id), periodo: cuenta.periodo,
          entidadNombre: `${cuenta.descripcion} · ${fee.cliente.nombre} · ${formatoMonto(cuenta.monto, cuenta.moneda)}`,
          payload: { tipo: 'cuenta', proyectoId: fee.id, ...cuenta },
        });
      }
    }
    return targets;
  },
};
