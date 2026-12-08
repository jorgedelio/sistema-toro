// Tools financieras/BI. TODAS mapeadas al objeto `bi` de la matriz (palanca
// independiente de `reporte`). CERO recálculo: invocan los services existentes
// (fiscalidad GT, soft delete y timezone ya resueltos ahí). El row-level entra
// solo por el ALS; el strip financiero lo aplica el servidor MCP.
import { kpis, trayectoriaMensual, flujoCaja, utilidadPorProyecto } from '../../services/reportes.js';

export const kpisFinancieros = {
  name: 'kpis_financieros',
  objeto: 'bi',
  description: 'KPIs financieros del período: facturación cobrada y por cobrar, ingreso recurrente mensual (MRR), proyección anual (utilidad neta), flujo de efectivo, caja acumulada, meses de colchón, clientes activos y conversión de ventas. Montos consolidados en GTQ. Sin fechas devuelve el año en curso.',
  inputSchema: {
    type: 'object',
    properties: {
      desde: { type: 'string', description: 'Fecha inicial YYYY-MM-DD (opcional)' },
      hasta: { type: 'string', description: 'Fecha final YYYY-MM-DD (opcional)' },
      empresaId: { type: 'number', description: 'Limitar a una empresa (opcional; 1=Universo Podcast, 2=Delio, 3=Guatecosas, 4=Casa Delio)' },
    },
  },
  execute: ({ desde, hasta, empresaId }) => kpis({ desde, hasta, empresaId }),
};

export const trayectoria = {
  name: 'trayectoria_mensual',
  objeto: 'bi',
  description: 'Trayectoria mensual del año: ingreso recurrente, de proyecto, variable y utilidad proyectada por mes (muestra la caída al terminar proyectos). Montos en GTQ.',
  inputSchema: {
    type: 'object',
    properties: {
      anio: { type: 'number', description: 'Año (default: año en curso)' },
      empresaId: { type: 'number', description: 'Limitar a una empresa (opcional)' },
    },
  },
  execute: ({ anio, empresaId }) => trayectoriaMensual({ anio: anio || new Date().getFullYear(), empresaId }),
};

export const flujo = {
  name: 'flujo_caja',
  objeto: 'bi',
  description: 'Flujo de caja por mes del año: entradas (cuotas pagadas) y salidas (costos), en GTQ.',
  inputSchema: {
    type: 'object',
    properties: {
      anio: { type: 'number', description: 'Año (default: año en curso)' },
      empresaId: { type: 'number', description: 'Limitar a una empresa (opcional)' },
    },
  },
  execute: ({ anio, empresaId }) => flujoCaja({ anio: anio || new Date().getFullYear(), empresaId }),
};

export const utilidadProyectos = {
  name: 'utilidad_por_proyecto',
  objeto: 'bi',
  description: 'Utilidad detallada por proyecto: ingreso, IVA, ISR, costos directos, overhead prorrateado, utilidad neta y margen. En GTQ.',
  inputSchema: {
    type: 'object',
    properties: {
      empresaId: { type: 'number', description: 'Limitar a una empresa (opcional)' },
    },
  },
  execute: ({ empresaId }) => utilidadPorProyecto({ empresaId }),
};

export const TOOLS_FINANCIERAS = [kpisFinancieros, trayectoria, flujo, utilidadProyectos];
