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

// ── Reglas de cobro (espejo de server/src/services/fiscal.js) ──
export function r2(x) {
  return Math.round((Number(x) + 1e-9) * 100) / 100;
}

export function saldoCuenta(total, cobrado = 0) {
  return r2(Number(total) - Number(cobrado || 0));
}

export function ivaDeSaldo(saldo, masIva) {
  if (!masIva) return 0;
  const s = Number(saldo) || 0;
  return redondear(s - s / 1.12);
}

export function desgloseCobro(cuentas) {
  let iva = 0, total = 0;
  for (const c of cuentas) { iva += ivaDeSaldo(c.saldo, c.masIva); total += Number(c.saldo) || 0; }
  return { iva: redondear(iva), total: redondear(total), subtotal: redondear(total - iva) };
}

export function retencionIsr(total, retieneIsr) {
  return retieneIsr ? redondear((Number(total) || 0) / 1.12 * 0.05) : 0;
}

export function diasCreditoEfectivos(diasCredito, diasDefault = 5) {
  const d = diasCredito === null || diasCredito === undefined || diasCredito === '' ? diasDefault : Number(diasCredito);
  return Number.isFinite(d) && d >= 0 ? Math.floor(d) : diasDefault;
}
