// Espejo de server/src/services/fiscal.js para previews en vivo en la UI.
export function redondear(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function calcularImpuestos(precio) {
  const p = Number(precio) || 0;
  return {
    precio: redondear(p),
    base: redondear(p / 1.12),
    iva: redondear((p * 12) / 112),
    isr: redondear((p / 1.12) * 0.05),
  };
}

export function calcularUtilidad(precio, costosDirectos = 0) {
  const { base, iva, isr } = calcularImpuestos(precio);
  const utilidad = redondear(precio - costosDirectos - iva - isr);
  return { base, iva, isr, utilidad, margen: precio > 0 ? redondear((utilidad / precio) * 100) : 0 };
}
