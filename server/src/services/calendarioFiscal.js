// Calendario fiscal (TORO Backoffice, Fase 5; fórmula de §1.4).
//
// Obligaciones del mes en curso, por fecha:
//  - Declaración de IVA del mes: vence el último día del mes siguiente.
//    Débito = IVA de los fees activos del mes de clientes con factura o «Por
//    confirmar» + IVA de las cuotas únicas con factura emitidas en el mes.
//    Crédito = IVA de los gastos del mes en quetzales con factura (fijos según
//    su marca conFactura; el resto, con número de factura). Estimado = débito − crédito.
//  - ISR trimestral: último día del mes siguiente al trimestre, SIN monto: el
//    régimen está pendiente de confirmar con el contador (D4) y fiscal.js no
//    se toca hasta entonces.
//  - Cierre contable: día 8 del mes siguiente.
// Son estimaciones con lo registrado; las fechas se confirman con el contador.

import { aGTQ, r2, ivaContenido } from './fiscal.js';
import { DIA_MS } from '../automatizaciones/types.js';
import { cargarFees } from './fees.js';
import { tieneFactura } from './cuentasPagar.js';
import { nombreMes } from './gastosFijos.js';
import { cuotasUnicas, mesesDesde } from './presupuesto.js';
import { emisionDe } from './dossier.js';
import { obtenerConfig } from './config.js';

const diaDe = (fecha) => Math.floor(new Date(fecha).getTime() / DIA_MS);
const suma = (l, f) => l.reduce((t, x) => t + f(x), 0);
const ORDINALES = ['1.er', '2.º', '3.er', '4.º'];
const fechaDia = (ms) => new Date(ms).toISOString().slice(0, 10);

/** El gasto da crédito fiscal: en quetzales de origen y con factura. */
export function daCredito(costo) {
  if (costo.estadoPago === 'RECHAZADA') return false;
  if (costo.moneda !== 'GTQ' || (costo.monedaOriginal && costo.monedaOriginal !== 'GTQ')) return false;
  return costo.gastoFijoId ? costo.gastoFijo?.conFactura !== false : tieneFactura(costo);
}

export function calendarioFiscal({ fees = [], unicas = [], gastos = [], ahora, tipoCambio }) {
  const hoy = Math.floor(ahora.getTime() / DIA_MS);
  const [{ mes, fin }] = mesesDesde(ahora, 1);
  const y = ahora.getUTCFullYear();
  const m = ahora.getUTCMonth();
  const nombre = nombreMes(mes).split(' ')[0];

  const debitoFees = suma(
    fees.filter((f) => f.estado === 'ACTIVO' && !f.esReembolso && diaDe(f.fechaInicio) <= fin && f.cliente?.preferenciaFactura !== 'NO'),
    (f) => ivaContenido(aGTQ(Number(f.valorTotal), f.moneda, tipoCambio)),
  );
  const debitoUnicas = suma(
    unicas.filter((c) => !c.sinFactura && new Date(emisionDe(c)).toISOString().slice(0, 7) === mes),
    (c) => ivaContenido(aGTQ(Number(c.monto), c.moneda, tipoCambio)),
  );
  const credito = suma(
    gastos.filter((g) => new Date(g.fecha).toISOString().slice(0, 7) === mes && daCredito(g)),
    (g) => ivaContenido(Number(g.monto)),
  );
  const debito = r2(debitoFees + debitoUnicas);
  const trimestre = Math.floor(m / 3);
  const obligaciones = [
    {
      clave: 'iva', titulo: `Declaración de IVA de ${nombre}`,
      fecha: fechaDia(Date.UTC(y, m + 2, 0)),
      montoEstimado: r2(debito - credito), debito, credito: r2(credito),
      detalle: 'Débito de clientes con factura o por confirmar, menos el crédito de los gastos del mes en quetzales con factura',
    },
    {
      clave: 'isr', titulo: `ISR del ${ORDINALES[trimestre]} trimestre`,
      fecha: fechaDia(Date.UTC(y, trimestre * 3 + 4, 0)),
      montoEstimado: null,
      detalle: 'Pago a cuenta del trimestre; el monto depende del régimen, que falta confirmar con el contador',
    },
    {
      clave: 'cierre', titulo: `Cierre contable de ${nombre}`,
      fecha: fechaDia(Date.UTC(y, m + 1, 8)),
      montoEstimado: null,
      detalle: 'Conciliar bancos y cerrar cuentas por cobrar y por pagar del mes',
    },
  ]
    .map((o) => ({ ...o, dias: diaDe(o.fecha) - hoy }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
  return { mes, nombre: nombreMes(mes), obligaciones };
}

export async function cargarCalendarioFiscal(db, { ahora, deps = {} }) {
  const { tipoCambio } = deps.config || await obtenerConfig();
  const [{ inicio, fin }] = mesesDesde(ahora, 1);
  const [fees, unicas, gastos] = await Promise.all([
    cargarFees(db, { soloActivos: true }),
    cuotasUnicas(db, { desde: inicio, hasta: fin }),
    db.costo.findMany({
      where: { eliminado: false, fecha: { gte: new Date(inicio * DIA_MS), lt: new Date((fin + 1) * DIA_MS) } },
      select: {
        monto: true, moneda: true, monedaOriginal: true, fecha: true, estadoPago: true, numeroFactura: true,
        gastoFijoId: true, gastoFijo: { select: { conFactura: true } },
      },
    }),
  ]);
  return calendarioFiscal({ fees, unicas, gastos, ahora, tipoCambio });
}
