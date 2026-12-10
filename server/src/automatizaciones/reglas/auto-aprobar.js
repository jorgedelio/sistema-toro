// Regla a6 del TORO Backoffice: un gasto «Por aprobar» con factura y total
// (en GTQ) menor o igual al umbral de aprobación se aprueba solo. Corre en el
// ciclo financiero y, con payload.costoId, al registrar el gasto y al anotar
// su factura (los tres momentos del Backoffice). Umbral 0 = no aprueba nada.
// El periodo lleva el monto: si un gasto aprobado cambia de monto vuelve a
// «Por aprobar» y la regla puede evaluarlo otra vez.
import { TRIGGER, ACCION } from '../types.js';
import { obtenerConfig, obtenerFinanzas } from '../../services/config.js';
import { formatoMonto } from '../../services/cuentasCobrar.js';
import { REGLA_AUTO_APROBAR, autoAprobable } from '../../services/cuentasPagar.js';

export default {
  key: REGLA_AUTO_APROBAR,
  nombre: 'Aprobar gastos pequeños',
  descripcion: 'Aprueba sin pasar por Gerencia los gastos que ya traen factura y no superan el umbral de aprobación de Configuración → Finanzas. Con umbral 0 no aprueba ninguno.',
  grupo: 'finanzas',
  trigger: TRIGGER.MANUAL,
  accion: ACCION.APROBAR_GASTO,
  entidadTipo: 'COSTO',

  async evaluar({ db, payload, deps }) {
    const umbral = deps?.umbral ?? (await obtenerFinanzas()).umbralAprobacion;
    if (!(umbral > 0)) return [];
    const tipoCambio = deps?.tipoCambio ?? (await obtenerConfig()).tipoCambio;
    const where = { eliminado: false, estadoPago: 'POR_APROBAR', numeroFactura: { not: null } };
    if (payload?.costoId) where.id = Number(payload.costoId);
    const gastos = await db.costo.findMany({ where, include: { colaborador: { select: { nombre: true } } }, orderBy: { id: 'asc' } });
    return gastos.filter((g) => autoAprobable(g, { umbral, tipoCambio })).map((g) => ({
      entidadId: String(g.id),
      periodo: `aprobacion:${g.moneda}${Number(g.monto).toFixed(2)}`,
      entidadNombre: `Gasto N.º ${g.id} aprobado solo: ${g.colaborador?.nombre || 'proveedor'} · ${formatoMonto(g.monto, g.moneda)}`,
      payload: { costoId: g.id, monto: g.monto, moneda: g.moneda },
    }));
  },
};
