// Importación del TORO Backoffice (Fase 6): traducción PURA de cada fila del
// Backoffice al modelo de Sistema Toro. Sin base de datos ni efectos: las
// claves foráneas llegan ya resueltas por el orquestador (importar.js).
//
// Convención de fechas del repo: una fecha del Backoffice («AAAA-MM-DD») se
// guarda como medianoche UTC; su día es su fecha UTC. Las horas del Backoffice
// («AAAA-MM-DD HH:MM») son hora de pared de Guatemala (UTC-6).
import { createHash } from 'node:crypto';
import { r2 } from '../fiscal.js';
import { FORMAS_COBRO, FORMA_NO_REGISTRADA } from '../cuentasCobrar.js';
import { APROBADOR_FIJO } from '../gastosFijos.js';
import { APROBADOR_AUTOMATICO } from '../cuentasPagar.js';

export const IMPORTADOR = 'Importación del Backoffice';
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

// ── Utilidades ──
const vacio = (v) => (v === undefined || v === null || String(v).trim() === '' ? null : String(v).trim());

/** «2026-12-03» → Date 2026-12-03T00:00:00Z (null si no es una fecha). */
export function fechaDia(s) {
  const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

/** «2026-12-03 20:47» (hora de Guatemala) → instante UTC. */
export function fechaHoraGT(s) {
  const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  if (!m) return fechaDia(s);
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] + 6, +m[5]));
}

export const normalizar = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Huella estable de lo que se escribe: detecta cambios del origen al re-importar. */
export function huella(datos) {
  const estable = (v) => {
    if (v instanceof Date) return v.toISOString();
    if (v && typeof v === 'object' && typeof v.toNumber === 'function') return v.toNumber();
    if (Array.isArray(v)) return v.map(estable);
    if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, estable(v[k])]));
    return v;
  };
  return createHash('sha256').update(JSON.stringify(estable(datos))).digest('hex').slice(0, 32);
}

// ── Clientes ──
const PREFERENCIA = { 'sí': 'SI', si: 'SI', no: 'NO', 'por confirmar': 'POR_CONFIRMAR' };
const ESTILOS = { moderno: 'MODERNO', elegante: 'ELEGANTE', divertido: 'DIVERTIDO', minimal: 'MINIMAL' };
const color = (c) => (/^#[0-9a-f]{6}$/i.test(String(c || '').trim()) ? String(c).trim().toLowerCase() : null);

/**
 * Cliente del Backoffice. El crédito 0 del Backoffice vale 5 días (bug F13,
 * `credito or 5`): se importa como «sin crédito propio» (null = el default de
 * 5), que conserva el comportamiento; el aviso lo reporta. `pausa` no se
 * importa: es derivada (D22).
 */
export function mapCliente(c) {
  const credito = Number(c.credito);
  return {
    nombre: String(c.nombre || '').trim() || `Cliente ${c.id}`,
    nit: vacio(c.nit),
    contacto: vacio(c.contacto),
    email: vacio(c.email),
    telefono: vacio(c.telefono),
    preferenciaFactura: PREFERENCIA[String(c.factura || '').trim().toLowerCase()] || 'POR_CONFIRMAR',
    diasCredito: Number.isFinite(credito) && credito > 0 ? Math.round(credito) : null,
    paquete: vacio(c.paquete),
    contenidoMensual: (Array.isArray(c.contenido) ? c.contenido : [])
      .filter((p) => Array.isArray(p) && p[0])
      .map(([tipo, cantidad]) => ({ tipo: String(tipo), cantidad: Number(cantidad) || 0 })),
    notaPendiente: vacio(c.nota),
    notaResuelta: !!c.notaOk,
    instagram: vacio(c.ig),
    colorMarca1: color(c.c1),
    colorMarca2: color(c.c2),
    colorMarca3: color(c.c3),
    estiloCobro: ESTILOS[String(c.estilo || '').trim().toLowerCase()] || null,
  };
}
export const avisoCreditoCero = (c) => Number(c.credito) === 0;

// ── Proveedores y gastos fijos ──
export const mapProveedor = (p) => ({
  nombre: String(p.nombre || '').trim() || `Proveedor ${p.id}`,
  tipo: 'PROVEEDOR',
  nit: vacio(p.nit),
  tipoProveedor: vacio(p.tipo),
  retieneIsr: !!p.isr,
});

/**
 * Gasto fijo. `sf` del Backoffice es «sin fecha» (app.py: sf = día vacío), no
 * «sin factura»: sin fecha → diaPago null (vence el día 1). Varios días de pago
 * se reducen al primero (F12) y se avisa.
 */
export function mapFijo(f, { proveedorId = null, desde }) {
  const dias = (Array.isArray(f.dias) ? f.dias : []).map(Number).filter((d) => d >= 1 && d <= 31);
  return {
    nombre: String(f.n || '').trim() || `Gasto fijo ${f.id}`,
    proveedorId,
    monto: r2(Number(f.monto) || 0),
    moneda: String(f.mon).toUpperCase() === 'USD' ? 'USD' : 'GTQ',
    diaPago: f.sf || !dias.length ? null : dias[0],
    nota: vacio(f.nota),
    activo: true,
    desde,
  };
}
export const avisoVariosDias = (f) => Array.isArray(f.dias) && f.dias.length > 1;

// ── Fees ──
/** Fee → Proyecto RECURRENTE. El ancla (F3) es el día de inicio. */
export function mapFee(r, { clienteId }) {
  const prox = fechaDia(r.prox);
  const inicio = fechaDia(r.inicio) || prox;
  return {
    clienteId,
    nombre: String(r.concepto || '').trim() || 'Fee mensual',
    tipo: 'RECURRENTE',
    valorTotal: r2(Number(r.monto) || 0),
    moneda: 'GTQ',
    fechaInicio: inicio || new Date(0),
    proximoCobro: prox,
    esReembolso: !!r.reemb,
    estado: r.activo ? 'ACTIVO' : 'PAUSADO',
  };
}
/** Ingreso mensual del Backoffice: fees activos, no reembolso, (inicio or prox) ≤ hoy. */
export function ingresoMensualBackoffice(recurrentes, hoyISO) {
  let mensual = 0;
  for (const r of recurrentes) {
    if (!r.activo || r.reemb) continue;
    const desde = r.inicio || r.prox;
    if (desde && desde <= hoyISO) mensual += Number(r.monto) || 0;
  }
  return r2(mensual);
}

// ── Cuentas por cobrar ──
/** Fee de origen («fee recurrente R-4») o null. */
export const feeDeCuenta = (f) => (String(f.origen || '').match(/fee recurrente\s+(\S+)/i) || [])[1] || null;

/** Periodo AAAA-MM del fee: del concepto («… — diciembre 2026») o de la emisión. */
export function periodoDeCuenta(f) {
  const m = String(f.concepto || '').match(/—\s*([a-záéíóúñ]+)\s+(\d{4})\s*$/i);
  if (m) {
    const i = MESES.indexOf(normalizar(m[1]));
    if (i >= 0) return `${m[2]}-${String(i + 1).padStart(2, '0')}`;
  }
  return String(f.emision || '').slice(0, 7) || null;
}

/** «Cobro Q4,250.00 · Transferencia BI doc. 1» → { monto, forma, referencia } (app.py: cobrar). */
export function parsearCobro(texto) {
  const m = String(texto || '').match(/^Cobro\s+(-?)(?:US\$|Q|\$)\s?([\d,]+(?:\.\d+)?)\s*(?:·\s*([\s\S]*))?$/);
  if (!m || m[1]) return null;
  const monto = r2(Number(m[2].replace(/,/g, '')));
  if (!(monto > 0)) return null;
  const resto = (m[3] || '').trim();
  const forma = FORMAS_COBRO.find((f) => normalizar(resto).startsWith(normalizar(f)));
  const referencia = (forma ? resto.slice(forma.length) : resto).replace(/^[\s·:-]+/, '').trim();
  return { monto, forma: forma || FORMA_NO_REGISTRADA, referencia: referencia ? referencia.slice(0, 120) : null };
}

const eventosDe = (eventos, entidad, ref) => eventos
  .filter((e) => e.entidad === entidad && String(e.ref) === String(ref))
  .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)) || a.id - b.id);

/**
 * Cobros de una cuenta reconstruidos desde `eventos`. Si no suman `cobrado`,
 * la diferencia va como cobro de ajuste «No registrada» (se reporta); si
 * suman de más (no debería: el Backoffice no anula cobros), se recortan al
 * `cobrado` y se reporta el exceso.
 */
export function cobrosDeCuenta(f, eventos) {
  const cobrado = r2(Number(f.cobrado) || 0);
  const cobros = [];
  let suma = 0;
  let exceso = 0;
  for (const e of eventosDe(eventos, 'cxc', f.id)) {
    const c = parsearCobro(e.texto);
    if (!c) continue;
    const disponible = r2(cobrado - suma);
    if (disponible <= 0) { exceso = r2(exceso + c.monto); continue; }
    const monto = Math.min(c.monto, disponible);
    if (monto < c.monto) exceso = r2(exceso + c.monto - monto);
    cobros.push({ eventoId: e.id, fecha: fechaDia(e.fecha), ...c, monto: r2(monto) });
    suma = r2(suma + monto);
  }
  const falta = r2(cobrado - suma);
  const fechaAjuste = cobros.length ? cobros[cobros.length - 1].fecha : fechaDia(f.emision);
  return { cobros, ajuste: falta > 0 ? { monto: falta, fecha: fechaAjuste } : null, exceso };
}

const esRecordatorio = (texto) => /^Recordatorio\b/i.test(String(texto || ''));

/** Nota fijada con el historial de la cuenta (D14/D15): lleva su N.º del Backoffice. */
export function historialDeCuenta(f, eventos) {
  const lineas = eventosDe(eventos, 'cxc', f.id).filter((e) => !esRecordatorio(e.texto))
    .map((e) => `· ${String(e.fecha).slice(0, 10)} — ${e.texto}`);
  return [`Historial del Backoffice · cuenta N.º ${f.id}`, ...lineas].join('\n');
}

/** Cuenta por cobrar → CuotaPago (estado y fechaPago los fija el orquestador con los cobros). */
export function mapCuenta(f, { proyectoId, periodo = null, esFee = false, reembolso = false }) {
  const fel = vacio(f.fel);
  return {
    proyectoId,
    numero: esFee ? 0 : 1,
    descripcion: String(f.concepto || '').trim() || `Cuenta ${f.id}`,
    monto: r2(Number(f.total) || 0),
    moneda: 'GTQ',
    fechaEmision: fechaDia(f.emision),
    fechaVencimiento: fechaDia(f.vence) || fechaDia(f.emision),
    numeroFactura: fel && normalizar(fel) !== 'sin factura' ? fel : null,
    sinFactura: !!f.sinFac,
    facturaEmitida: !!f.facOk,
    fechaFacturaEmitida: f.facOk ? fechaDia(f.facFecha) : null,
    masIva: !!f.masIva,
    base: Number(f.base) > 0 ? r2(Number(f.base)) : null,
    origen: esFee ? 'FEE_RECURRENTE' : 'IMPORTACION',
    reembolso,
    periodo: esFee ? periodo : null,
  };
}

/** Proyecto PROYECTO que lleva una cuota única (D2: toda cuenta cuelga de un proyecto). */
export const proyectoDeCuentaUnica = (f, { clienteId }) => ({
  clienteId,
  nombre: String(f.concepto || '').trim() || `Cuenta ${f.id}`,
  tipo: 'PROYECTO',
  valorTotal: r2(Number(f.total) || 0),
  moneda: 'GTQ',
  fechaInicio: fechaDia(f.emision) || new Date(0),
  fechaFin: fechaDia(f.emision),
  estado: 'TERMINADO',
});

// ── Cuentas por pagar ──
const ESTADOS_PAGO = { 'por aprobar': 'POR_APROBAR', aprobada: 'APROBADA', rechazada: 'RECHAZADA', pagada: 'PAGADA' };

/** Gasto → Costo. `fijo` es la fila del Backoffice (para el monto en USD original). */
export function mapGasto(g, { colaboradorId, proyectoId = null, gastoFijoId = null, fijo = null, tipoCambio, eventos = [] }) {
  const estadoPago = ESTADOS_PAGO[normalizar(g.estado)] || 'POR_APROBAR';
  const evs = eventosDe(eventos, 'cxp', g.id);
  const pago = [...evs].reverse().find((e) => /^Pagada\b/.test(e.texto));
  const aprobacion = [...evs].reverse().find((e) => /^Aprobado\b/.test(e.texto));
  let aprobadoPor = null;
  if (estadoPago === 'APROBADA' || estadoPago === 'PAGADA') {
    if (g.fijo) aprobadoPor = APROBADOR_FIJO;
    else if (aprobacion && /automáticamente/.test(aprobacion.texto)) aprobadoPor = APROBADOR_AUTOMATICO;
    else if (aprobacion) aprobadoPor = aprobacion.texto.replace(/^Aprobado por\s*/, '').trim() || IMPORTADOR;
    else aprobadoPor = IMPORTADOR;
  }
  const usd = fijo && String(fijo.mon).toUpperCase() === 'USD' && Number(fijo.monto) > 0;
  return {
    colaboradorId,
    proyectoId,
    descripcion: String(g.concepto || '').trim() || `Gasto ${g.id}`,
    monto: r2(Number(g.total) || 0),
    moneda: 'GTQ',
    tipo: proyectoId ? 'DIRECTO' : 'FIJO',
    periodicidad: 'UNICA',
    fecha: fechaDia(g.fecha) || new Date(0),
    fechaVencimiento: fechaDia(g.vence),
    estadoPago,
    numeroFactura: vacio(g.factura),
    facturaPedida: !!g.pedida,
    aprobadoPor,
    fechaPago: estadoPago === 'PAGADA' ? fechaDia(pago?.fecha) || fechaDia(g.vence) || fechaDia(g.fecha) : null,
    gastoFijoId,
    mes: vacio(g.mes),
    ...(usd ? { montoOriginal: r2(Number(fijo.monto)), monedaOriginal: 'USD', tipoCambioAplicado: Number(tipoCambio) } : {}),
  };
}

// ── Mensajes ──
const CANALES = { whatsapp: 'WHATSAPP', correo: 'CORREO', 'whatsapp correo': 'WHATSAPP_CORREO', proveedor: 'PROVEEDOR' };

/** A qué apunta el mensaje: la cuenta (ref numérica), el gasto (G-…) o el cliente (estado de cuenta). */
export function destinoDeMensaje(m) {
  const canal = normalizar(m.canal);
  if (canal === 'proveedor' || /^G-/.test(String(m.ref))) return { tabla: 'cxp', entidadTipo: 'COSTO' };
  if (String(m.etapa) === 'estado') return { tabla: 'clientes', entidadTipo: 'CLIENTE' };
  return { tabla: 'cxc', entidadTipo: 'FACTURA' };
}

export function mapMensaje(m, { entidadTipo, entidadId, clienteId = null }) {
  const canal = CANALES[normalizar(m.canal)] || 'WHATSAPP';
  const etapa = String(m.etapa ?? '').trim();
  let tipo = 'RECORDATORIO';
  if (entidadTipo === 'COSTO') tipo = 'PEDIR_FACTURA';
  else if (etapa === 'manual') tipo = 'MANUAL';
  else if (etapa === 'estado') tipo = 'ESTADO_CUENTA';
  const automatico = /^-?\d+$/.test(etapa) || tipo === 'PEDIR_FACTURA';
  const enviadoEn = vacio(m.enviado) ? fechaHoraGT(m.enviado) : null;
  return {
    tipo, entidadTipo, entidadId, clienteId,
    para: String(m.para || '').trim(),
    canal,
    etapa: etapa || null,
    texto: String(m.texto || ''),
    creadoEn: fechaDia(m.creado) || new Date(0),
    creadoPor: automatico ? 'Sistema' : 'Backoffice',
    enviadoEn,
    enviadoPor: enviadoEn ? 'Backoffice' : null,
  };
}

// ── Configuración, banco, reglas, usuarios ──
/** cfg del Backoffice → clave de Configuracion. Las internas (ultimo, semilla…) no se importan. */
export const CLAVES_CFG = { umbral: 'umbralAprobacion', minimo: 'umbralCaja', tc: 'tipoCambio', msgEquipo: 'mensajeEquipo', cobroTel: 'cobroWhatsapp' };
/** Datos de depósito: van a la CuentaBancaria principal (Fase 4), no a Configuracion. */
export const CLAVES_DEPOSITO_CFG = ['banco', 'cuentaTipo', 'cuentaNum', 'cuentaNombre'];

/** Los valores de cfg vienen en JSON («"BANCO"», 1500). */
export function valorCfg(v) {
  try {
    const x = JSON.parse(v);
    return x === null || x === undefined ? '' : String(x);
  } catch {
    return String(v ?? '');
  }
}

const TIPO_CUENTA = { monetaria: 'Monetaria', ahorro: 'Ahorro', ahorros: 'Ahorro' };
/** Cuenta del Backoffice (+ datos de depósito de cfg) → CuentaBancaria. */
export function mapCuentaBancaria(cuenta, cfg) {
  const c = (k) => vacio(valorCfg(cfg[k] ?? ''));
  const saldo = r2(Number(cuenta?.saldo) || 0);
  return {
    nombre: String(cuenta?.nombre || '').trim() || 'Cuenta principal',
    banco: c('banco') || 'Banco',
    tipo: TIPO_CUENTA[normalizar(c('cuentaTipo'))] || 'Monetaria',
    numero: c('cuentaNum'),
    aNombreDe: c('cuentaNombre'),
    moneda: 'GTQ',
    // El Backoffice no distingue «saldo 0» de «nunca capturado»: 0 = sin capturar
    ...(saldo !== 0 ? { saldo } : {}),
  };
}

/** Reglas del Backoffice → reglaKey de Sistema Toro (no existe a2). */
export const REGLAS = {
  a1: 'proyecto-terminado-cxc', a3: 'fee-recurrente', a4: 'recordatorio-cobro', a5: 'cliente-moroso',
  a6: 'auto-aprobar', a7: 'conciliacion', a8: 'flujo-caja', a9: 'pedir-factura', a10: 'gastos-fijos',
};

/** Rol del Backoffice → rol de Sistema Toro (para la invitación, que se hace a mano). */
export const ROLES = { gerencia: 'ADMIN', contabilidad: 'CONTABILIDAD', cuentas: 'EJECUTIVO' };
