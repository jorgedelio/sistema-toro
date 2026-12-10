// Regla a10 del TORO Backoffice: el primer ciclo de cada mes genera la cuenta
// por pagar de cada gasto fijo activo con monto (ya aprobada, factura
// «Recurrente», vence el día de pago). Fijos sin monto no generan nada: salen
// en la Bandeja como «faltan montos». La corre el ciclo financiero (orden F1).
import { TRIGGER, ACCION, claveMesGT } from '../types.js';
import { obtenerConfig } from '../../services/config.js';
import { idEmpresaUnica } from '../../services/empresa.js';
import { formatoMonto } from '../../services/cuentasCobrar.js';
import { REGLA_GASTOS_FIJOS, cuentaDelMes, nombreMes } from '../../services/gastosFijos.js';

export default {
  key: REGLA_GASTOS_FIJOS,
  nombre: 'Gastos fijos del mes',
  descripcion: 'Cada mes genera la cuenta por pagar de cada gasto fijo con monto, ya aprobada, con vencimiento en su día de pago. Los fijos en dólares se convierten con el tipo de cambio del día.',
  grupo: 'finanzas',
  trigger: TRIGGER.MANUAL,
  accion: ACCION.GENERAR_FIJO,
  entidadTipo: 'GASTO_FIJO',

  async evaluar({ db, ahora, deps }) {
    const mes = claveMesGT(ahora);
    const fijos = await db.gastoFijo.findMany({
      where: { eliminado: false, activo: true, monto: { gt: 0 } }, orderBy: { id: 'asc' },
    });
    if (!fijos.length) return [];
    const yaGenerados = new Set((await db.costo.findMany({
      where: { gastoFijoId: { in: fijos.map((f) => f.id) }, mes }, select: { gastoFijoId: true },
    })).map((c) => c.gastoFijoId));
    const pendientes = fijos.filter((f) => !yaGenerados.has(f.id));
    if (!pendientes.length) return [];
    const tipoCambio = deps?.tipoCambio ?? (await obtenerConfig()).tipoCambio;
    const empresaId = deps?.empresaId ?? await idEmpresaUnica();
    return pendientes.map((f) => {
      const cuenta = cuentaDelMes(f, mes, { tipoCambio, empresaId });
      return {
        entidadId: String(f.id),
        periodo: mes,
        entidadNombre: `Gasto fijo ${f.nombre} de ${nombreMes(mes)} · ${formatoMonto(cuenta.monto, 'GTQ')}`,
        payload: { cuenta },
      };
    });
  },

  async contar({ db }) {
    return db.costo.count({ where: { gastoFijoId: { not: null }, eliminado: false } });
  },
};
