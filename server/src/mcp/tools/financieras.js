// Tools financieras/BI. TODAS mapeadas al objeto `bi` de la matriz (palanca
// independiente de `reporte`). CERO recálculo: invocan los services existentes
// (fiscalidad GT, soft delete y timezone ya resueltos ahí). El row-level entra
// solo por el ALS; el strip financiero lo aplica el servidor MCP.
import { kpis, trayectoriaMensual, flujoCaja, utilidadPorProyecto } from '../../services/reportes.js';
import { ahoraGT } from '../../automatizaciones/types.js';
import { cargarTablero } from '../../services/dossier.js';
import { cargarPresupuesto } from '../../services/presupuesto.js';
import { cargarCalendarioFiscal } from '../../services/calendarioFiscal.js';
import { cargarIngresosPorCliente } from '../../services/ingresosCliente.js';

export const kpisFinancieros = {
  name: 'kpis_financieros',
  objeto: 'bi',
  description: 'KPIs financieros del período: facturación cobrada y por cobrar, ingreso recurrente mensual (MRR), proyección anual (utilidad neta), flujo de efectivo, caja acumulada, meses de colchón, clientes activos y conversión de ventas. Montos consolidados en GTQ. Sin fechas devuelve el año en curso.',
  inputSchema: {
    type: 'object',
    properties: {
      desde: { type: 'string', description: 'Fecha inicial YYYY-MM-DD (opcional)' },
      hasta: { type: 'string', description: 'Fecha final YYYY-MM-DD (opcional)' },
    },
  },
  execute: ({ desde, hasta }) => kpis({ desde, hasta }),
};

export const trayectoria = {
  name: 'trayectoria_mensual',
  objeto: 'bi',
  description: 'Trayectoria mensual del año: ingreso recurrente, de proyecto y utilidad proyectada por mes (muestra la caída al terminar proyectos). Montos en GTQ.',
  inputSchema: {
    type: 'object',
    properties: {
      anio: { type: 'number', description: 'Año (default: año en curso)' },
    },
  },
  execute: ({ anio }) => trayectoriaMensual({ anio: anio || new Date().getFullYear() }),
};

export const flujo = {
  name: 'flujo_caja',
  objeto: 'bi',
  description: 'Flujo de caja por mes del año: entradas (cuotas pagadas) y salidas (costos), en GTQ.',
  inputSchema: {
    type: 'object',
    properties: {
      anio: { type: 'number', description: 'Año (default: año en curso)' },
    },
  },
  execute: ({ anio }) => flujoCaja({ anio: anio || new Date().getFullYear() }),
};

export const utilidadProyectos = {
  name: 'utilidad_por_proyecto',
  objeto: 'bi',
  description: 'Utilidad detallada por proyecto: ingreso, IVA, ISR, costos directos, overhead prorrateado, utilidad neta y margen. En GTQ.',
  inputSchema: { type: 'object', properties: {} },
  execute: () => utilidadPorProyecto(),
};

// TORO Backoffice (Fase 5): las mismas lecturas de Tablero, Presupuesto,
// Calendario fiscal e Ingresos por cliente, con el proxy de solo lectura.
const sinArgumentos = { type: 'object', properties: {} };

export const tablero = {
  name: 'tablero_financiero',
  objeto: 'bi',
  description: 'Indicadores de hoy: ingreso mensual (MRR) y por arrancar, saldo en bancos, por cobrar, vencido, por pagar, gastos por aprobar, cobrado del mes, días para cobrar, antigüedad de cartera y flujo proyectado de 8 semanas. En GTQ.',
  inputSchema: sinArgumentos,
  execute: (_args, { db }) => cargarTablero(db, { ahora: ahoraGT() }),
};

export const presupuesto = {
  name: 'presupuesto_3_meses',
  objeto: 'bi',
  description: 'Resultado proyectado del mes actual y los 2 siguientes: fees sin IVA + cuotas únicas sin IVA − gastos fijos = resultado antes de planilla; incluye los gastos fijos del mes y cuáles no tienen monto. En GTQ.',
  inputSchema: sinArgumentos,
  execute: (_args, { db }) => cargarPresupuesto(db, { ahora: ahoraGT() }),
};

export const calendario = {
  name: 'calendario_fiscal',
  objeto: 'bi',
  description: 'Obligaciones fiscales del mes en curso con su fecha: declaración de IVA (débito, crédito y estimado), ISR trimestral (sin monto) y cierre contable. Estimaciones con lo registrado; en GTQ.',
  inputSchema: sinArgumentos,
  execute: (_args, { db }) => cargarCalendarioFiscal(db, { ahora: ahoraGT() }),
};

export const ingresosCliente = {
  name: 'ingresos_por_cliente',
  objeto: 'bi',
  description: 'Por cliente: ingreso mensual hoy, por arrancar, pausado, reembolso de pauta (aparte), cuotas únicas y costos directos del año, peso en el ingreso y contenido contratado. En GTQ.',
  inputSchema: sinArgumentos,
  execute: (_args, { db }) => cargarIngresosPorCliente(db, { ahora: ahoraGT() }),
};

export const TOOLS_FINANCIERAS = [kpisFinancieros, trayectoria, flujo, utilidadProyectos, tablero, presupuesto, calendario, ingresosCliente];
