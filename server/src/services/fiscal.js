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

// ── Reglas de cobro heredadas del TORO Backoffice ──
// Se replican al centavo (fuente: app.py / web/index.html del Backoffice).
// Correcciones deliberadas de bugs del Backoffice marcadas con CORRECCIÓN.

const errorNegocio = (mensaje) => Object.assign(new Error(mensaje), { status: 400 });
const formatoQ = (n) => `Q${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * Redondeo del Backoffice: round(x + 1e-9, 2). El empujón de 1e-9 hace que
 * los .5 que el float guarda como .4999… suban, igual que allá.
 */
export function r2(x) {
  return Math.round((Number(x) + 1e-9) * 100) / 100;
}

/** Saldo de una cuenta por cobrar: total − cobrado. */
export function saldoCuenta(total, cobrado = 0) {
  return r2(Number(total) - Number(cobrado || 0));
}

/**
 * «+ IVA 12 %»: el total actual pasa a ser la base y se le suma el 12 %.
 * Rechaza cuentas ya cobradas (el Backoffice hace lo mismo).
 * @returns {{ base: number, total: number }}
 */
export function agregarIva({ total, cobrado = 0 }) {
  if (saldoCuenta(total, cobrado) <= 0) throw errorNegocio('Esta cuenta ya está cobrada.');
  const base = r2(total);
  return { base, total: r2(base * 1.12) };
}

/**
 * Quitar el IVA agregado: el total vuelve a la base (o total/1.12 si no hay
 * base guardada). Rechaza con mensaje si lo cobrado supera esa base.
 * @returns {{ base: null, total: number }}
 */
export function quitarIva({ total, base, cobrado = 0 }) {
  const b = Number(base) || r2(Number(total) / 1.12);
  if (b < Number(cobrado || 0)) throw errorNegocio(`Ya se cobró ${formatoQ(cobrado)}: no se puede quitar el IVA.`);
  return { base: null, total: b };
}

/** IVA contenido en el saldo de una cuenta con IVA agregado (imagen de cobro). */
export function ivaDeSaldo(saldo, masIva) {
  if (!masIva) return 0;
  const s = Number(saldo) || 0;
  return redondear(s - s / 1.12);
}

/**
 * Desglose de la imagen/texto de cobro: total = Σ saldos; IVA = Σ IVA de las
 * cuentas con IVA agregado; subtotal = total − IVA.
 * @param {{ saldo: number, masIva?: boolean }[]} cuentas
 */
export function desgloseCobro(cuentas) {
  let iva = 0, total = 0;
  for (const c of cuentas) { iva += ivaDeSaldo(c.saldo, c.masIva); total += Number(c.saldo) || 0; }
  return { iva: redondear(iva), total: redondear(total), subtotal: redondear(total - iva) };
}

/**
 * IVA contenido en un monto con IVA incluido. Solo hay IVA si la operación
 * lleva factura (clientes «Sí» o «Por confirmar»; cuentas sin `sinFactura`).
 * Sin redondear: los reportes suman y redondean el total.
 */
export function ivaContenido(monto, conFactura = true) {
  const m = Number(monto) || 0;
  return conFactura ? m - m / 1.12 : 0;
}

/** Neto de un fee para el presupuesto: sin IVA salvo clientes sin factura. */
export function netoFee(monto, preferenciaFactura) {
  const m = Number(monto) || 0;
  return preferenciaFactura === 'NO' ? m : m / 1.12;
}

/**
 * Retención de ISR estimada a un proveedor que la tiene marcada: 5 % de la
 * base sin IVA. Es informativa: el gasto se paga por el total (Backoffice).
 */
export function retencionIsr(total, retieneIsr) {
  return retieneIsr ? redondear((Number(total) || 0) / 1.12 * 0.05) : 0;
}

/** Días de crédito efectivos de un cliente. */
export function diasCreditoEfectivos(diasCredito, diasDefault = 5) {
  // CORRECCIÓN (Backoffice `credito or 5`): un cliente de contado (0 días)
  // vencía a los 5 días. Acá 0 es 0; solo null/vacío usa el default.
  const d = diasCredito === null || diasCredito === undefined || diasCredito === '' ? diasDefault : Number(diasCredito);
  return Number.isFinite(d) && d >= 0 ? Math.floor(d) : diasDefault;
}

/**
 * Vencimiento = emisión + días de crédito (fechas GT: se suman días
 * calendario sobre los campos UTC).
 */
export function fechaVencimiento(emision, diasCredito, diasDefault = 5) {
  const e = new Date(emision);
  return new Date(e.getTime() + diasCreditoEfectivos(diasCredito, diasDefault) * 86400000);
}

/**
 * Suma `k` meses a una fecha GT recortando al último día del mes (addM del
 * Backoffice). Con `diaAncla` el día se toma del ancla y no de la fecha.
 * CORRECCIÓN: addM tomaba el día de la fecha anterior, así que un fee del 31
 * pasaba a 28 en febrero y se quedaba en 28; anclado al día de inicio vuelve
 * al 31 en marzo.
 */
export function sumarMeses(fecha, k = 1, diaAncla = null) {
  const f = new Date(fecha);
  const m0 = f.getUTCMonth() + k;
  const anio = f.getUTCFullYear() + Math.floor(m0 / 12);
  const mes = ((m0 % 12) + 12) % 12;
  const ultimo = new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate();
  const dia = Math.min(diaAncla || f.getUTCDate(), ultimo);
  return new Date(Date.UTC(anio, mes, dia, f.getUTCHours(), f.getUTCMinutes(), f.getUTCSeconds()));
}
