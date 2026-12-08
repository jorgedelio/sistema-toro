// Lógica fiscal de Guatemala — única fuente de verdad del servidor.
// El precio de venta SIEMPRE incluye IVA (12%).
//   Base imponible = Precio ÷ 1.12
//   IVA            = Precio × 12 ÷ 112
//   ISR            = Base × 5%
//   Utilidad neta  = Precio − costos directos − IVA − ISR

export function redondear(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function calcularImpuestos(precio) {
  const p = Number(precio) || 0;
  const iva = redondear((p * 12) / 112);
  const base = redondear(p / 1.12);
  const isr = redondear(base * 0.05);
  return { precio: redondear(p), base, iva, isr };
}

export function calcularUtilidad(precio, costosDirectos = 0, overhead = 0) {
  const { base, iva, isr } = calcularImpuestos(precio);
  const utilidad = redondear(precio - costosDirectos - iva - isr - overhead);
  return {
    precio: redondear(Number(precio) || 0),
    base,
    iva,
    isr,
    costosDirectos: redondear(Number(costosDirectos) || 0),
    overhead: redondear(Number(overhead) || 0),
    utilidad,
    margen: precio > 0 ? redondear((utilidad / precio) * 100) : 0,
  };
}

// Conversión de moneda: los consolidados se expresan en GTQ.
export function aGTQ(monto, moneda, tipoCambio) {
  const m = Number(monto) || 0;
  return moneda === 'USD' ? redondear(m * Number(tipoCambio)) : redondear(m);
}
