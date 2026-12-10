// Presupuesto de 3 meses (TORO Backoffice, Fase 5; fórmula de §1.4).
//
// Mes actual y los 2 siguientes: Σ neto de los fees activos (sin IVA salvo
// clientes sin factura, fiscal.netoFee) + cuotas únicas sin IVA emitidas en el
// mes − gastos fijos (USD × tipo de cambio) = resultado antes de planilla.
// Los fijos sin monto se marcan («antes de …»). Todo en GTQ.

import { aGTQ, r2, netoFee } from './fiscal.js';
import { DIA_MS } from '../automatizaciones/types.js';
import { cargarFees } from './fees.js';
import { montoGTQ, nombreMes } from './gastosFijos.js';
import { emisionDe } from './dossier.js';
import { obtenerConfig } from './config.js';

const diaDe = (fecha) => Math.floor(new Date(fecha).getTime() / DIA_MS);
const suma = (l, f) => l.reduce((t, x) => t + f(x), 0);
export const MESES_PRESUPUESTO = 3;

/** Meses [{ mes: 'AAAA-MM', inicio, fin }] desde el de `ahora` (días enteros). */
export function mesesDesde(ahora, n = MESES_PRESUPUESTO) {
  const y = ahora.getUTCFullYear();
  const m = ahora.getUTCMonth();
  return Array.from({ length: n }, (_, k) => {
    const inicio = Date.UTC(y, m + k, 1);
    return {
      mes: new Date(inicio).toISOString().slice(0, 7),
      inicio: inicio / DIA_MS,
      fin: Date.UTC(y, m + k + 1, 0) / DIA_MS,
    };
  });
}

/**
 * `fees`: proyectos RECURRENTE con cliente.preferenciaFactura; `unicas`:
 * cuotas de proyectos tipo PROYECTO; `fijos`: GastoFijo activos.
 */
export function presupuesto3Meses({ fees = [], unicas = [], fijos = [], ahora, tipoCambio }) {
  const cuentan = fees.filter((f) => f.estado === 'ACTIVO' && !f.esReembolso);
  const vigentes = fijos.filter((f) => f.activo);
  const meses = mesesDesde(ahora).map(({ mes, fin }) => {
    const feesNetos = suma(cuentan.filter((f) => diaDe(f.fechaInicio) <= fin),
      (f) => netoFee(aGTQ(Number(f.valorTotal), f.moneda, tipoCambio), f.cliente?.preferenciaFactura));
    const unicasNetas = suma(unicas.filter((c) => new Date(emisionDe(c)).toISOString().slice(0, 7) === mes), (c) => {
      const total = aGTQ(Number(c.monto), c.moneda, tipoCambio);
      return c.sinFactura ? total : total / 1.12;
    });
    const fijosMes = suma(vigentes.filter((f) => !f.desde || diaDe(f.desde) <= fin), (f) => montoGTQ(f, tipoCambio));
    return {
      mes, nombre: nombreMes(mes),
      feesNetos: r2(feesNetos), unicasNetas: r2(unicasNetas), fijosMes: r2(fijosMes),
      resultado: r2(feesNetos + unicasNetas - fijosMes),
    };
  });
  return {
    meses,
    faltaMonto: vigentes.filter((f) => !(Number(f.monto) > 0)).map((f) => f.nombre),
    fijos: vigentes.map((f) => ({
      id: f.id, nombre: f.nombre, nota: f.nota || null, diaPago: f.diaPago ?? null,
      monto: Number(f.monto), moneda: f.moneda, montoGTQ: montoGTQ(f, tipoCambio),
    })),
    totalFijosMes: r2(suma(vigentes, (f) => montoGTQ(f, tipoCambio))),
    tipoCambio,
  };
}

/** Cuotas de proyectos (no fees) emitidas entre dos días, con su emisión efectiva. */
export async function cuotasUnicas(db, { desde, hasta }) {
  const rango = { gte: new Date(desde * DIA_MS), lt: new Date((hasta + 1) * DIA_MS) };
  const cuotas = await db.cuotaPago.findMany({
    where: {
      eliminado: false,
      proyecto: { eliminado: false, tipo: 'PROYECTO', cliente: { eliminado: false } },
      OR: [
        { fechaEmision: rango },
        { fechaEmision: null, fechaEnvio: rango },
        { fechaEmision: null, fechaEnvio: null, fechaVencimiento: rango },
      ],
    },
    select: {
      id: true, monto: true, moneda: true, sinFactura: true, fechaEmision: true, fechaEnvio: true, fechaVencimiento: true,
      proyecto: { select: { clienteId: true } },
    },
  });
  return cuotas;
}

export async function cargarPresupuesto(db, { ahora, deps = {} }) {
  const { tipoCambio } = deps.config || await obtenerConfig();
  const meses = mesesDesde(ahora);
  const [fees, unicas, fijos] = await Promise.all([
    cargarFees(db, { soloActivos: true }),
    cuotasUnicas(db, { desde: meses[0].inicio, hasta: meses[meses.length - 1].fin }),
    db.gastoFijo.findMany({ where: { eliminado: false, activo: true }, orderBy: { nombre: 'asc' } }),
  ]);
  return presupuesto3Meses({ fees, unicas, fijos, ahora, tipoCambio });
}
