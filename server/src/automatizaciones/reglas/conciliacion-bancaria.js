// Regla a7 del TORO Backoffice: conciliación bancaria. Cada movimiento nuevo
// se cruza con las cuentas por cobrar (ingresos) o por pagar (egresos); la
// lógica y sus correcciones (D6 b y c) viven en services/tesoreria.js. La
// corre el ciclo (orden F1) y, al registrar un movimiento, se corre en el
// momento solo para ese movimiento.
import { TRIGGER, ACCION } from '../types.js';
import { formatoMonto } from '../../services/cuentasCobrar.js';
import { REGLA_CONCILIACION } from '../../services/tesoreria.js';

export default {
  key: REGLA_CONCILIACION,
  nombre: 'Conciliación bancaria',
  descripcion: 'Cruza cada movimiento del banco con las cuentas por cobrar y por pagar: cobra o paga lo que coincide, sugiere cuando hay dudas y alerta si salió dinero sin aprobación.',
  grupo: 'finanzas',
  trigger: TRIGGER.MANUAL,
  accion: ACCION.CONCILIAR_MOVIMIENTO,
  entidadTipo: 'MOVIMIENTO',

  async evaluar({ db, payload }) {
    const where = { eliminado: false, estado: 'NUEVO' };
    if (payload?.movimientoId) where.id = Number(payload.movimientoId);
    const movs = await db.movimientoBancario.findMany({
      where, include: { cuenta: { select: { moneda: true } } }, orderBy: [{ fecha: 'asc' }, { id: 'asc' }],
    });
    return movs.map((m) => ({
      entidadId: String(m.id),
      periodo: 'conciliacion',
      entidadNombre: `Movimiento N.º ${m.id} ${formatoMonto(m.monto, m.cuenta.moneda)}: ${m.descripcion}`,
      payload: { movimientoId: m.id },
    }));
  },

  async contar({ db }) {
    return db.movimientoBancario.count({ where: { eliminado: false, estado: { not: 'NUEVO' } } });
  },
};
