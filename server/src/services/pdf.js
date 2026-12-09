import path from 'node:path';
import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';
import { calcularImpuestos, aGTQ } from './fiscal.js';
import { totalCotizacion } from './automatizaciones.js';
import { obtenerConfig } from './config.js';

const NEGRO = '#000000';
// Paleta Toro: naranja = acento; vino + crema = bloque de marca del encabezado.
const NARANJA = '#C84D19';
const VINO = '#500711';
const CREMA = '#F2D69D';
const GRIS = '#555555';

// Fuentes Inter (TTF estáticas en server/assets/fonts, licencia SIL OFL) para que
// el PDF use la misma tipografía de marca que la app, en vez de Times/Helvetica.
const FONT_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../assets/fonts');
function registrarInter(doc) {
  const reg = path.join(FONT_DIR, 'Inter-Regular.ttf');
  const bold = path.join(FONT_DIR, 'Inter-Bold.ttf');
  doc.registerFont('Inter', reg);
  doc.registerFont('Inter-Bold', bold);
  // Alias por-documento: la plantilla de cotización usa nombres built-in (Helvetica*,
  // Times-Bold); se redirigen a Inter para rendir en la tipografía de marca sin tocar
  // cada llamada. Solo afecta a este documento (no al PDF de Proyecto).
  doc.registerFont('Helvetica', reg);
  doc.registerFont('Helvetica-Bold', bold);
  doc.registerFont('Helvetica-Oblique', reg);
  doc.registerFont('Times-Bold', bold);
}

// Plantilla de marca del PDF de cotización clásico (campo `Cotizacion.plantilla`).
// Hay una sola marca; cualquier clave desconocida cae en `toro`.
const PLANTILLAS = {
  toro: { titulo: 'TORO CONTENT FACTORY', lema: 'Fábrica de contenido' },
};

const simbolo = (moneda) => (moneda === 'USD' ? '$' : 'Q');
const fmt = (n) => Number(n).toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Texto claro u oscuro según el fondo, para que el contraste sea legible
function textoSobre(hex) {
  const h = (hex || '#000000').replace('#', '');
  if (h.length < 6) return '#ffffff';
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#000000' : '#ffffff';
}

// `emisor` = la empresa única (Datos de Toro: nombre, nit, direccion), la pasan las rutas.
const lineaEmisor = (emisor) => [emisor?.nombre, emisor?.nit ? `NIT ${emisor.nit}` : null].filter(Boolean).join(' · ');

export function generarPDFCotizacion(cotizacion, opciones, res) {
  const { logoBuffer = null, emisor = null } = opciones || {};
  const marca = PLANTILLAS[cotizacion.plantilla] || PLANTILLAS.toro;
  const s = simbolo(cotizacion.moneda);
  const total = totalCotizacion(cotizacion);
  const { base, iva } = calcularImpuestos(total);

  const doc = new PDFDocument({ size: 'LETTER', margin: 50, font: path.join(FONT_DIR, 'Inter-Regular.ttf') });
  registrarInter(doc);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${cotizacion.numero}.pdf"`);
  doc.pipe(res);

  // Encabezado de marca: logo de la empresa emisora si existe; si no, título de texto.
  doc.rect(0, 0, doc.page.width, 110).fill(VINO);
  let logoOk = false;
  if (logoBuffer) {
    try { doc.image(logoBuffer, 50, 30, { fit: [190, 50] }); logoOk = true; } catch { logoOk = false; }
  }
  if (!logoOk) {
    doc.fill(CREMA).font('Inter-Bold').fontSize(28).text(marca.titulo, 50, 35);
    doc.fill('#ffffff').font('Inter').fontSize(11).text(marca.lema, 50, 73);
  }
  doc.fill('#ffffff').font('Inter').fontSize(10)
    .text(`Cotización ${cotizacion.numero}`, 0, 45, { align: 'right', width: doc.page.width - 50 })
    .text(new Date(cotizacion.fecha).toLocaleDateString('es-GT', { day: 'numeric', month: 'long', year: 'numeric' }),
      0, 60, { align: 'right', width: doc.page.width - 50 });

  // Datos del cliente
  let y = 140;
  doc.fill(NEGRO).font('Inter-Bold').fontSize(16).text('Cotización para:', 50, y);
  y += 24;
  doc.font('Inter-Bold').fontSize(12).text(cotizacion.cliente.nombre, 50, y);
  y += 16;
  doc.font('Inter').fontSize(10).fill(GRIS);
  if (cotizacion.cliente.contacto) { doc.text(cotizacion.cliente.contacto, 50, y); y += 14; }
  if (cotizacion.cliente.email) { doc.text(cotizacion.cliente.email, 50, y); y += 14; }
  if (cotizacion.cliente.nit) { doc.text(`NIT: ${cotizacion.cliente.nit}`, 50, y); y += 14; }

  // Tabla de líneas
  y += 20;
  const colDesc = 50, colCant = 350, colPrecio = 410, colTotal = 490;
  doc.rect(50, y, doc.page.width - 100, 22).fill(NARANJA);
  doc.fill('#ffffff').font('Inter-Bold').fontSize(10)
    .text('Descripción', colDesc + 8, y + 6)
    .text('Cant.', colCant, y + 6)
    .text('Precio', colPrecio, y + 6)
    .text('Total', colTotal, y + 6);
  y += 28;

  doc.fill(NEGRO).font('Inter').fontSize(10);
  for (const l of cotizacion.lineas) {
    const totalLinea = Number(l.cantidad) * Number(l.precioUnitario);
    const alto = doc.heightOfString(l.descripcion, { width: colCant - colDesc - 16 });
    doc.text(l.descripcion, colDesc + 8, y, { width: colCant - colDesc - 16 });
    doc.text(fmt(l.cantidad), colCant, y);
    doc.text(`${s}${fmt(l.precioUnitario)}`, colPrecio, y);
    doc.text(`${s}${fmt(totalLinea)}`, colTotal, y);
    y += Math.max(alto, 14) + 8;
    doc.moveTo(50, y - 4).lineTo(doc.page.width - 50, y - 4).strokeColor('#dddddd').stroke();
  }

  // Totales (lógica fiscal GT: el precio incluye IVA)
  y += 10;
  doc.font('Inter').fontSize(10).fill(GRIS)
    .text('Base imponible:', colPrecio - 60, y).text(`${s}${fmt(base)}`, colTotal, y);
  y += 16;
  doc.text('IVA (12%) incluido:', colPrecio - 60, y).text(`${s}${fmt(iva)}`, colTotal, y);
  y += 20;
  doc.rect(colPrecio - 70, y - 4, doc.page.width - 50 - (colPrecio - 70), 26).fill(NEGRO);
  doc.fill(NARANJA).font('Inter-Bold').fontSize(12)
    .text('TOTAL:', colPrecio - 60, y + 2)
    // Alineado a la derecha dentro de la barra: anclado en colTotal, con 5+ cifras
    // PDFKit lo partía en dos líneas o lo sacaba del borde
    .text(`${s}${fmt(total)}`, colPrecio, y + 2, { width: doc.page.width - 58 - colPrecio, align: 'right', lineBreak: false });

  // Pie
  y += 50;
  doc.fill(GRIS).font('Inter').fontSize(9)
    .text(`Validez de la oferta: ${cotizacion.validezDias} días a partir de la fecha de emisión.`, 50, y);
  if (cotizacion.notas) {
    y += 16;
    doc.text(cotizacion.notas, 50, y, { width: doc.page.width - 100 });
  }
  doc.page.margins.bottom = 0; // el pie vive bajo el margen: sin esto PDFKit abriría otra página
  // El emisor (Datos de Toro) ya nombra a la marca; el título queda solo como respaldo
  doc.fill(NARANJA).font('Inter').fontSize(9).text(lineaEmisor(emisor) || marca.titulo, 50, doc.page.height - 66);
  if (emisor?.direccion) doc.fill(GRIS).font('Inter').fontSize(8.5).text(emisor.direccion, 50, doc.page.height - 53, { width: doc.page.width - 100 });

  doc.end();
}

// ── Reporte de proyecto ──
const fechaLarga = (f) => {
  if (!f) return '—';
  // f puede ser Date (Prisma) o string; anclar al mediodía evita el corrimiento por zona horaria
  const iso = (f instanceof Date ? f.toISOString() : String(f)).split('T')[0];
  return new Date(`${iso}T12:00:00`).toLocaleDateString('es-GT', { day: '2-digit', month: 'short', year: 'numeric' });
};
const ESTADO_PROY = { ACTIVO: 'Activo', PAUSADO: 'Pausado', TERMINADO: 'Terminado' };

function estadoCuota(c) {
  if (c.estado === 'PAGADA') return 'Pagada';
  if (new Date(c.fechaVencimiento) < new Date()) return 'Vencida';
  return 'Pendiente';
}

// Gradiente violeta del módulo "Proyectos"
const PROY_V1 = '#8b5cf6';
const PROY_V2 = '#6d28d9';

// Reporte de proyecto con estilo CleanMyMac, tema claro/oscuro y una sola página.
// opciones: { tema: 'claro'|'oscuro', logoBuffer: Buffer|null }
export async function generarPDFProyecto(proyecto, utilidad, opciones, res) {
  const { tema = 'claro', logoBuffer = null } = opciones || {};
  const { tipoCambio } = await obtenerConfig(); // para las filas SUMA (consolidadas en GTQ)
  const oscuro = tema === 'oscuro';
  const T = oscuro
    ? { bg: '#0a0a0a', card: '#171717', borde: '#2a2a2a', texto: '#f5f5f5', tenue: '#a3a3a3', linea: '#262626', zebra: '#1c1c1c' }
    : { bg: '#ffffff', card: '#ffffff', borde: '#e5e5e5', texto: '#171717', tenue: '#737373', linea: '#efefef', zebra: '#f8f8f8' };
  const s = simbolo(proyecto.moneda);

  const doc = new PDFDocument({ size: 'LETTER', margin: 40 });
  const W = doc.page.width;
  const H = doc.page.height;
  const X = 40;
  const ANCHO = W - 80;

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="reporte-proyecto-${proyecto.id}.pdf"`);
  doc.pipe(res);

  // Fondo según tema
  doc.rect(0, 0, W, H).fill(T.bg);

  const gradVioleta = (x1, y1, x2, y2) => doc.linearGradient(x1, y1, x2, y2).stop(0, PROY_V1).stop(1, PROY_V2);

  // ── Barra superior: logo + fecha ──
  let y = 36;
  if (logoBuffer) {
    try { doc.image(logoBuffer, X, y - 4, { fit: [120, 30] }); } catch { /* ignore */ }
  } else {
    doc.circle(X + 9, y + 8, 9).fill(NARANJA);
    doc.fill(T.texto).font('Helvetica-Bold').fontSize(13).text('Sistema Toro', X + 24, y + 1);
  }
  doc.fill(T.tenue).font('Helvetica').fontSize(8.5)
    .text('Reporte de proyecto', 0, y - 2, { width: W - X, align: 'right' })
    .text(new Date().toLocaleDateString('es-GT', { day: 'numeric', month: 'long', year: 'numeric' }), 0, y + 9, { width: W - X, align: 'right' });
  y += 32;

  // ── Header: banda con gradiente violeta + ícono + nombre ──
  const hH = 52;
  doc.roundedRect(X, y, ANCHO, hH, 14).fill(gradVioleta(X, y, X + ANCHO, y + hH));
  // chip de ícono (cuadro translúcido con un ícono de "lista" dibujado con líneas)
  doc.roundedRect(X + 12, y + 11, 30, 30, 8).fill('rgba(255,255,255,0.22)');
  [0, 7, 14].forEach((dy) => doc.roundedRect(X + 20, y + 19 + dy, 14, 2.4, 1).fill('#ffffff'));
  doc.fill('#ffffff').font('Helvetica-Bold').fontSize(18).text(proyecto.nombre, X + 52, y + 16, { width: ANCHO - 64, ellipsis: true, lineBreak: false });
  y += hH + 12;

  // ── Metadatos ──
  const tipo = proyecto.tipo === 'RECURRENTE' ? 'Recurrente' : 'Proyecto';
  const valorTxt = `${s}${fmt(proyecto.valorTotal)}${proyecto.tipo === 'RECURRENTE' ? '/mes' : ''}`;
  const meta = [
    proyecto.cliente.nombre, tipo, valorTxt,
    `${fechaLarga(proyecto.fechaInicio)} – ${proyecto.fechaFin ? fechaLarga(proyecto.fechaFin) : 'sin fin'}`,
    ESTADO_PROY[proyecto.estado] || proyecto.estado,
  ].join('   ·   ');
  doc.fill(T.tenue).font('Helvetica').fontSize(9).text(meta, X, y, { width: ANCHO });
  y = doc.y + 14;

  // ── Resumen financiero (grid de tarjetas KPI) ──
  y = encabezadoSeccion(doc, 'Resumen financiero', y, X, gradVioleta, T);
  // Espeja la pantalla del proyecto: 6 tarjetas en el mismo orden, utilidad
  // bruta (sin overhead prorrateado), margen y ROI calculados sobre ella.
  const margen = utilidad.ingreso > 0
    ? Math.round((utilidad.utilidadBruta / utilidad.ingreso) * 100 * 10) / 10
    : 0;
  const roi = utilidad.costosDirectos > 0
    ? Math.round((utilidad.utilidadBruta / utilidad.costosDirectos) * 100 * 10) / 10
    : null;
  const kpis = [
    { l: 'Ingresos', v: `${s}${fmt(utilidad.ingreso)}`, sub: 'Total bruto' },
    { l: 'Costos', v: `-${s}${fmt(utilidad.costosDirectos)}`, sub: 'Costos directos' },
    { l: 'IVA (12% incluido)', v: `-${s}${fmt(utilidad.iva)}` },
    { l: 'ISR (5% s/ base)', v: `-${s}${fmt(utilidad.isr)}` },
    { l: `Ganancia · margen ${fmt(margen)}%`, v: `${s}${fmt(utilidad.utilidadBruta)}`, destacado: true, sub: 'Utilidad neta' },
    { l: 'ROI', v: roi === null ? '—' : `${fmt(roi)}%`, sub: 'Retorno sobre la inversión', color: roi === null ? null : roi < 0 ? SEM_ROJO : roi < 30 ? SEM_AMARILLO : SEM_VERDE },
  ];
  const cols = 3, gap = 10, cardW = (ANCHO - gap * (cols - 1)) / cols, cardH = 48;
  kpis.forEach((k, i) => {
    const cx = X + (i % cols) * (cardW + gap);
    const cy = y + Math.floor(i / cols) * (cardH + gap);
    if (k.destacado) {
      doc.roundedRect(cx, cy, cardW, cardH, 10).fillOpacity(oscuro ? 0.18 : 0.10).fill(PROY_V1).fillOpacity(1);
      doc.roundedRect(cx, cy, cardW, cardH, 10).lineWidth(1.2).stroke(PROY_V1);
    } else {
      doc.roundedRect(cx, cy, cardW, cardH, 10).fill(T.card);
      doc.roundedRect(cx, cy, cardW, cardH, 10).lineWidth(0.8).stroke(T.borde);
    }
    doc.fill(T.tenue).font('Helvetica').fontSize(7.5).text(k.l, cx + 10, cy + 8, { width: cardW - 20, ellipsis: true, lineBreak: false });
    doc.fill(k.color || (k.destacado ? PROY_V1 : T.texto)).font('Helvetica-Bold').fontSize(13).text(k.v, cx + 10, cy + 21, { width: cardW - 20, lineBreak: false });
    if (k.sub) doc.fill(T.tenue).font('Helvetica').fontSize(7).text(k.sub, cx + 10, cy + 37, { width: cardW - 20, ellipsis: true, lineBreak: false });
  });
  y += Math.ceil(kpis.length / cols) * (cardH + gap) + 6;

  // ── Plan de pagos ──
  y = encabezadoSeccion(doc, 'Plan de pagos', y, X, gradVioleta, T);
  const colsP = [
    { t: '#', x: X + 8, w: 20 },
    { t: 'Descripción', x: X + 32, w: 170 },
    { t: 'Monto', x: X + 205, w: 75, align: 'right' },
    { t: 'Vence', x: X + 292, w: 70 },
    { t: 'Estado', x: X + 372, w: 60 },
    { t: 'Pago', x: X + 438, w: 75 },
  ];
  y = cabeceraTabla(doc, colsP, y, X, ANCHO, gradVioleta);
  if (!proyecto.cuotas.length) { doc.fill(T.tenue).font('Helvetica').fontSize(8.5).text('Sin cuotas registradas.', X + 8, y + 1); y += 16; }
  proyecto.cuotas.forEach((c, i) => {
    if (i % 2 === 1) doc.rect(X, y - 2, ANCHO, 15).fill(T.zebra);
    doc.fill(T.texto).font('Helvetica').fontSize(8.5);
    doc.text(String(c.numero), colsP[0].x, y, { width: colsP[0].w });
    doc.text(c.descripcion || `Cuota ${c.numero}`, colsP[1].x, y, { width: colsP[1].w, ellipsis: true, lineBreak: false });
    doc.text(`${simbolo(c.moneda)}${fmt(c.monto)}`, colsP[2].x, y, { width: colsP[2].w, align: 'right' });
    doc.text(fechaLarga(c.fechaVencimiento), colsP[3].x, y, { width: colsP[3].w });
    doc.text(estadoCuota(c), colsP[4].x, y, { width: colsP[4].w });
    doc.text(c.fechaPago ? fechaLarga(c.fechaPago) : '—', colsP[5].x, y, { width: colsP[5].w });
    y += 15;
  });
  // Fila SUMA (como en pantalla: total consolidado en GTQ con el tipo de cambio)
  const totalCuotas = proyecto.cuotas.reduce((acc, c) => acc + aGTQ(c.monto, c.moneda, tipoCambio), 0);
  doc.fill(T.tenue).font('Helvetica').fontSize(7).text('SUMA', colsP[2].x, y + 2, { width: colsP[2].w, align: 'right' });
  y += 10;
  doc.fill(PROY_V1).font('Helvetica-Bold').fontSize(9).text(`${simbolo('GTQ')}${fmt(totalCuotas)}`, colsP[2].x, y, { width: colsP[2].w, align: 'right' });
  y += 14;
  y += 12;

  // ── Costos directos ──
  const directos = proyecto.costos.filter((c) => c.tipo === 'DIRECTO');
  y = encabezadoSeccion(doc, 'Costos directos', y, X, gradVioleta, T);
  const colsC = [
    { t: 'Descripción', x: X + 8, w: 180 },
    { t: 'Colaborador', x: X + 195, w: 110 },
    { t: 'Periodicidad', x: X + 312, w: 65 },
    { t: 'Monto', x: X + 382, w: 65, align: 'right' },
    { t: 'Fecha', x: X + 453, w: 60 },
  ];
  const PERIOD_LABEL = { UNICA: 'Única', MENSUAL: 'Mensual', ANUAL: 'Anual' };
  y = cabeceraTabla(doc, colsC, y, X, ANCHO, gradVioleta);
  if (!directos.length) { doc.fill(T.tenue).font('Helvetica').fontSize(8.5).text('Sin costos directos registrados.', X + 8, y + 1); y += 16; }
  directos.forEach((c, i) => {
    if (i % 2 === 1) doc.rect(X, y - 2, ANCHO, 15).fill(T.zebra);
    doc.fill(T.texto).font('Helvetica').fontSize(8.5);
    doc.text(c.descripcion, colsC[0].x, y, { width: colsC[0].w, ellipsis: true, lineBreak: false });
    doc.text(c.colaborador?.nombre || '—', colsC[1].x, y, { width: colsC[1].w, ellipsis: true, lineBreak: false });
    doc.text(PERIOD_LABEL[c.periodicidad] || c.periodicidad, colsC[2].x, y, { width: colsC[2].w });
    doc.text(`${simbolo(c.moneda)}${fmt(c.monto)}`, colsC[3].x, y, { width: colsC[3].w, align: 'right' });
    doc.text(fechaLarga(c.fecha), colsC[4].x, y, { width: colsC[4].w });
    y += 15;
  });
  // Fila SUMA (total consolidado en GTQ)
  const totalCostos = directos.reduce((acc, c) => acc + aGTQ(c.monto, c.moneda, tipoCambio), 0);
  y += 4;
  doc.fill(T.tenue).font('Helvetica').fontSize(7).text('SUMA', colsC[3].x, y + 2, { width: colsC[3].w, align: 'right' });
  y += 10;
  doc.fill(PROY_V1).font('Helvetica-Bold').fontSize(9).text(`${simbolo('GTQ')}${fmt(totalCostos)}`, colsC[3].x, y, { width: colsC[3].w, align: 'right' });
  y += 14;

  // ── Footer ── (sin margen inferior para que no salte a otra página)
  doc.page.margins.bottom = 0;
  doc.fill(T.tenue).font('Helvetica').fontSize(7.5)
    .text(`Reporte generado el ${new Date().toLocaleDateString('es-GT', { day: 'numeric', month: 'long', year: 'numeric' })}  ·  Sistema Toro`, X, H - 34, { width: ANCHO, align: 'center', lineBreak: false });

  doc.end();
}

// ── Reporte de pauta (módulo Marketing) ──
const MKT_1 = '#f43f5e', MKT_2 = '#be123c'; // = acento del módulo Pautas (theme/modulos.js)
const SEM_ROJO = '#ef4444', SEM_AMARILLO = '#eab308', SEM_VERDE = '#22c55e';
const fmt0 = (n) => Number(n || 0).toLocaleString('es-GT', { maximumFractionDigits: 0 });
const MESES_PDF = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

// Dibuja una tarjeta KPI (etiqueta, valor, subtexto, color semáforo y barra opcional)
function tarjetaKPI(doc, cx, cy, w, h, T, { label, valor, sub, color, progreso }) {
  doc.roundedRect(cx, cy, w, h, 10).fill(T.card);
  doc.roundedRect(cx, cy, w, h, 10).lineWidth(0.8).stroke(T.borde);
  doc.fill(T.tenue).font('Helvetica').fontSize(7.5).text(label, cx + 10, cy + 8, { width: w - 20, ellipsis: true, lineBreak: false });
  doc.fill(color || T.texto).font('Helvetica-Bold').fontSize(14).text(valor, cx + 10, cy + 21, { width: w - 20, lineBreak: false });
  let yy = cy + 41;
  if (progreso != null) {
    doc.roundedRect(cx + 10, yy, w - 20, 4, 2).fill(T.zebra);
    const ancho = Math.max(0, Math.min(100, progreso)) / 100 * (w - 20);
    if (ancho > 0) doc.roundedRect(cx + 10, yy, ancho, 4, 2).fill(color || MKT_1);
    yy += 9;
  }
  if (sub) doc.fill(T.tenue).font('Helvetica').fontSize(7).text(sub, cx + 10, yy, { width: w - 20, ellipsis: true, lineBreak: false });
}

export function generarPDFPauta(pauta, opciones, res) {
  const { tema = 'claro', logoBuffer = null, tipoCambio = 7.8, impuestos = false } = opciones || {};
  const oscuro = tema === 'oscuro';
  const T = oscuro
    ? { bg: '#0a0a0a', card: '#171717', borde: '#2a2a2a', texto: '#f5f5f5', tenue: '#a3a3a3', linea: '#262626', zebra: '#1c1c1c' }
    : { bg: '#ffffff', card: '#ffffff', borde: '#e5e5e5', texto: '#171717', tenue: '#737373', linea: '#efefef', zebra: '#f4f4f4' };
  const moneda = pauta.moneda;
  const s = simbolo(moneda);
  const conv = (x, from, to) => { const m = Number(x || 0); if (!from || !to || from === to) return m; return from === 'USD' ? m * tipoCambio : m / tipoCambio; };
  const mM = (x) => `${s}${fmt(x)}`;
  const usd = (x) => `$${fmt(moneda === 'USD' ? Number(x || 0) : Number(x || 0) / tipoCambio)} USD`;

  // Cálculos (espejo del detalle en pantalla)
  const ventas = Number(pauta.ventas), leads = pauta.leads, pedidos = pauta.pedidos, meta = Number(pauta.meta);
  const hoy = new Date();
  const diasMes = new Date(pauta.anio, pauta.mes, 0).getDate();
  const esMesActual = pauta.anio === hoy.getFullYear() && pauta.mes === hoy.getMonth() + 1;
  const esPasado = pauta.anio < hoy.getFullYear() || (pauta.anio === hoy.getFullYear() && pauta.mes < hoy.getMonth() + 1);
  const diasTranscurridos = esMesActual ? hoy.getDate() : esPasado ? diasMes : 0;
  const diasRestantes = Math.max(0, diasMes - diasTranscurridos);
  const leadsDia = diasTranscurridos > 0 ? leads / diasTranscurridos : 0;
  const ticket = pedidos > 0 ? ventas / pedidos : null;
  const progresoMeta = meta > 0 ? (ventas / meta) * 100 : 0;
  const tendencia = (ventas > 0 && diasTranscurridos > 0) ? (ventas / diasTranscurridos) * diasMes : 0;
  const tendenciaPct = meta > 0 ? (tendencia / meta) * 100 : 0;
  const campanias = pauta.campanias || [];
  const pautaTotal = campanias.reduce((a, c) => a + conv(c.presupuesto, c.moneda, moneda), 0);
  // Costos de la pauta: los de sus campañas (CostoCampania) + los del módulo Costos con pautaId
  const PERIOD = { UNICA: 'Única', MENSUAL: 'Mensual', ANUAL: 'Anual' };
  const costosCampania = campanias.flatMap((c) => (c.costos || []).map((x) => ({ descripcion: x.descripcion, tipo: x.tipo || '—', monto: x.monto, moneda: x.moneda, periodicidad: x.periodicidad })));
  const costosPauta = (pauta.costos || []).map((x) => ({ descripcion: x.descripcion, tipo: x.tipo === 'FIJO' ? 'Fijo' : 'Directo', monto: x.monto, moneda: x.moneda, periodicidad: PERIOD[x.periodicidad] || x.periodicidad }));
  const costos = [...costosCampania, ...costosPauta];
  const costosTotal = costos.reduce((a, c) => a + conv(c.monto, c.moneda, moneda), 0);
  const peso = ventas > 0 ? (pautaTotal / ventas) * 100 : 0;
  const cpm = leads > 0 ? pautaTotal / leads : 0;
  const cpp = pedidos > 0 ? pautaTotal / pedidos : 0;
  const roas = pautaTotal > 0 ? ventas / pautaTotal : 0;
  const cac = pedidos > 0 ? costosTotal / pedidos : 0;
  // Resumen financiero (en GTQ, espejo del detalle): comisión SIEMPRE base sin IVA; el toggle agrega/desglosa impuestos
  const comisionBase = conv(Number(pauta.comision), moneda, 'GTQ');
  const costosDirGTQ = (pauta.costos || []).reduce((a, c) => a + conv(c.monto, c.moneda, 'GTQ'), 0);
  const finIva = impuestos ? comisionBase * 0.12 : 0;
  const finIsr = impuestos ? comisionBase * 0.05 : 0;
  const comisionMostrada = impuestos ? comisionBase * 1.12 : comisionBase;
  const finGanancia = comisionMostrada - finIva - finIsr - costosDirGTQ;
  const finRoi = costosDirGTQ > 0 ? (finGanancia / costosDirGTQ) * 100 : null;
  const qM = (x) => `Q${fmt(x)}`;
  const colMayor = (v, vd, am) => (v >= vd ? SEM_VERDE : v >= am ? SEM_AMARILLO : SEM_ROJO);
  const colMenor = (v, vd, am) => (v < vd ? SEM_VERDE : v <= am ? SEM_AMARILLO : SEM_ROJO);

  const doc = new PDFDocument({ size: 'LETTER', margin: 40 });
  const W = doc.page.width, H = doc.page.height, X = 40, ANCHO = W - 80;
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="pauta-${pauta.id}.pdf"`);
  doc.pipe(res);
  doc.rect(0, 0, W, H).fill(T.bg);
  const grad = (x1, y1, x2, y2) => doc.linearGradient(x1, y1, x2, y2).stop(0, MKT_1).stop(1, MKT_2);

  // Barra superior: logo + fecha
  let y = 36;
  if (logoBuffer) { try { doc.image(logoBuffer, X, y - 4, { fit: [120, 30] }); } catch { /* ignore */ } }
  else { doc.circle(X + 9, y + 8, 9).fill(NARANJA); doc.fill(T.texto).font('Helvetica-Bold').fontSize(13).text('Sistema Toro', X + 24, y + 1); }
  doc.fill(T.tenue).font('Helvetica').fontSize(8.5)
    .text('Reporte de pauta', 0, y - 2, { width: W - X, align: 'right' })
    .text(new Date().toLocaleDateString('es-GT', { day: 'numeric', month: 'long', year: 'numeric' }), 0, y + 9, { width: W - X, align: 'right' });
  y += 32;

  // Header con gradiente
  const hH = 46;
  doc.roundedRect(X, y, ANCHO, hH, 14).fill(grad(X, y, X + ANCHO, y + hH));
  doc.roundedRect(X + 12, y + 8, 30, 30, 8).fill('rgba(255,255,255,0.22)');
  // Ícono de marketing: 3 barras ascendentes (vector, evita glifos fuera de WinAnsi)
  { const bx = X + 12 + 8, by = y + 11 + 22, bw = 4, gap = 3;
    doc.fill('#ffffff')
      .rect(bx, by - 6, bw, 6).fill()
      .rect(bx + bw + gap, by - 11, bw, 11).fill()
      .rect(bx + (bw + gap) * 2, by - 16, bw, 16).fill(); }
  doc.fill('#ffffff').font('Helvetica-Bold').fontSize(18).text(pauta.nombre, X + 52, y + 16, { width: ANCHO - 64, ellipsis: true, lineBreak: false });
  y += hH + 12;
  doc.fill(T.tenue).font('Helvetica').fontSize(9).text(`${MESES_PDF[pauta.mes - 1]} ${pauta.anio}`, X, y, { width: ANCHO });
  y = doc.y + 10;

  // 6 KPIs de resultados
  y = encabezadoSeccion(doc, 'Resultados', y, X, grad, T);
  const kpis = [
    { label: 'Ventas', valor: mM(ventas), sub: usd(ventas) },
    { label: 'Leads', valor: fmt0(leads), sub: `${Math.round(leadsDia)} Leads/día` },
    { label: 'Pedidos', valor: fmt0(pedidos), sub: 'Clientes cerrados' },
    { label: 'Ticket promedio', valor: ticket === null ? '—' : mM(ticket), sub: ticket === null ? null : usd(ticket) },
    { label: 'Progreso meta', valor: `${fmt(progresoMeta)}%`, color: colMayor(progresoMeta, 80, 50), progreso: progresoMeta, sub: `Meta: ${s}${fmt0(meta)}` },
    { label: 'Tendencia', valor: mM(tendencia), color: colMayor(tendenciaPct, 80, 50), progreso: tendenciaPct, sub: `${diasRestantes} días restantes` },
  ];
  const cols = 3, gap = 8, cardW = (ANCHO - gap * (cols - 1)) / cols, cardH = 50;
  kpis.forEach((k, i) => tarjetaKPI(doc, X + (i % cols) * (cardW + gap), y + Math.floor(i / cols) * (cardH + gap), cardW, cardH, T, k));
  y += 2 * (cardH + gap) + 2;

  // Tabla de campañas
  y = encabezadoSeccion(doc, 'Campañas', y, X, grad, T);
  const colsCa = [
    { t: 'Descripción', x: X + 8, w: 150 },
    { t: 'Presupuesto', x: X + 160, w: 80, align: 'right' },
    { t: 'Leads', x: X + 248, w: 45, align: 'right' },
    { t: 'Inicio', x: X + 300, w: 70 },
    { t: 'Fin', x: X + 374, w: 70 },
    { t: 'Estado', x: X + 448, w: 65 },
  ];
  y = cabeceraTabla(doc, colsCa, y, X, ANCHO, grad);
  if (!campanias.length) { doc.fill(T.tenue).font('Helvetica').fontSize(8.5).text('Sin campañas registradas.', X + 8, y + 1); y += 15; }
  campanias.forEach((c, i) => {
    if (i % 2 === 1) doc.rect(X, y - 2, ANCHO, 15).fill(T.zebra);
    doc.fill(T.texto).font('Helvetica').fontSize(8.5);
    doc.text(c.nombre, colsCa[0].x, y, { width: colsCa[0].w, ellipsis: true, lineBreak: false });
    doc.text(`${simbolo(c.moneda)}${fmt(c.presupuesto)}`, colsCa[1].x, y, { width: colsCa[1].w, align: 'right' });
    doc.text(fmt0(c.leads), colsCa[2].x, y, { width: colsCa[2].w, align: 'right' });
    doc.text(fechaLarga(c.fechaInicio), colsCa[3].x, y, { width: colsCa[3].w });
    doc.text(c.fechaFin ? fechaLarga(c.fechaFin) : '—', colsCa[4].x, y, { width: colsCa[4].w });
    doc.text(c.estado, colsCa[5].x, y, { width: colsCa[5].w });
    y += 15;
  });
  // Resumen campañas
  doc.moveTo(X, y - 1).lineTo(X + ANCHO, y - 1).strokeColor(T.linea).lineWidth(1).stroke();
  doc.fill(T.tenue).font('Helvetica-Bold').fontSize(8.5).text(`${campanias.length} ${campanias.length === 1 ? 'campaña' : 'campañas'}`, colsCa[0].x, y + 4, { width: 140 });
  doc.fill(MKT_2).text(`${s}${fmt(pautaTotal)}`, colsCa[1].x, y + 4, { width: colsCa[1].w, align: 'right' });
  y += 18;

  // 6 KPIs de eficiencia
  y = encabezadoSeccion(doc, 'Eficiencia de pauta', y, X, grad, T);
  const kpis2 = [
    { label: 'Inversión en pauta', valor: mM(pautaTotal), sub: usd(pautaTotal) },
    { label: 'Peso de inversión', valor: `${fmt(peso)}%`, color: colMenor(peso, 10, 15), progreso: peso },
    { label: 'CPM', valor: mM(cpm), color: colMenor(cpm, 6, 10), sub: 'Costo por mensaje' },
    { label: 'CPP', valor: mM(cpp), color: colMenor(cpp, 60, 100), sub: 'Costo por pedido' },
    { label: 'CAC', valor: mM(cac), color: colMenor(cac, 70, 120), sub: 'Costo por cliente' },
    { label: 'ROAS', valor: `${(Math.round(roas * 10) / 10)}X`, color: colMayor(roas, 4, 2), sub: 'Retorno de pauta' },
  ];
  kpis2.forEach((k, i) => tarjetaKPI(doc, X + (i % cols) * (cardW + gap), y + Math.floor(i / cols) * (cardH + gap), cardW, cardH, T, k));
  y += 2 * (cardH + gap) + 2;

  // Tabla de costos
  y = encabezadoSeccion(doc, 'Costos', y, X, grad, T);
  const colsCo = [
    { t: 'Descripción', x: X + 8, w: 230 },
    { t: 'Tipo', x: X + 245, w: 130 },
    { t: 'Monto', x: X + 380, w: 70, align: 'right' },
    { t: 'Periodicidad', x: X + 458, w: 55 },
  ];
  y = cabeceraTabla(doc, colsCo, y, X, ANCHO, grad);
  if (!costos.length) { doc.fill(T.tenue).font('Helvetica').fontSize(8.5).text('Sin costos registrados.', X + 8, y + 1); y += 15; }
  costos.forEach((c, i) => {
    if (i % 2 === 1) doc.rect(X, y - 2, ANCHO, 15).fill(T.zebra);
    doc.fill(T.texto).font('Helvetica').fontSize(8.5);
    doc.text(c.descripcion, colsCo[0].x, y, { width: colsCo[0].w, ellipsis: true, lineBreak: false });
    doc.text(c.tipo || '—', colsCo[1].x, y, { width: colsCo[1].w, ellipsis: true, lineBreak: false });
    doc.text(`${simbolo(c.moneda)}${fmt(c.monto)}`, colsCo[2].x, y, { width: colsCo[2].w, align: 'right' });
    doc.text(c.periodicidad, colsCo[3].x, y, { width: colsCo[3].w });
    y += 15;
  });
  if (costos.length) {
    doc.moveTo(X, y - 1).lineTo(X + ANCHO, y - 1).strokeColor(T.linea).lineWidth(1).stroke();
    doc.fill(T.tenue).font('Helvetica-Bold').fontSize(8.5).text(`${costos.length} ${costos.length === 1 ? 'costo' : 'costos'}`, colsCo[0].x, y + 4, { width: 200 });
    doc.fill(MKT_2).text(`${s}${fmt(costosTotal)}`, colsCo[2].x, y + 4, { width: colsCo[2].w, align: 'right' });
  }
  y += 16;

  // 6 KPIs de resumen financiero (la comisión se ingresa sin IVA; el toggle agrega/desglosa impuestos)
  y = encabezadoSeccion(doc, 'Resumen financiero', y, X, grad, T);
  const kpis3 = [
    { label: 'Comisión', valor: qM(comisionMostrada), sub: impuestos ? 'Con IVA' : 'Sin IVA' },
    { label: 'Costos', valor: `-${qM(costosDirGTQ)}`, sub: 'Costos directos' },
    { label: 'IVA', valor: finIva ? `-${qM(finIva)}` : qM(0), sub: '12% incluido' },
    { label: 'ISR', valor: finIsr ? `-${qM(finIsr)}` : qM(0), sub: '5% s/ base' },
    { label: 'Ganancia', valor: qM(finGanancia), color: finGanancia >= 0 ? SEM_VERDE : SEM_ROJO, sub: 'Utilidad neta' },
    { label: 'ROI', valor: finRoi === null ? '—' : `${finRoi.toFixed(1)}%`, color: finRoi === null ? null : (finRoi < 0 ? SEM_ROJO : finRoi < 30 ? SEM_AMARILLO : SEM_VERDE), sub: 'Retorno sobre la inversión' },
  ];
  kpis3.forEach((k, i) => tarjetaKPI(doc, X + (i % cols) * (cardW + gap), y + Math.floor(i / cols) * (cardH + gap), cardW, cardH, T, k));
  y += 2 * (cardH + gap);

  // Footer
  doc.page.margins.bottom = 0;
  doc.fill(T.tenue).font('Helvetica').fontSize(7.5)
    .text(`Reporte generado el ${new Date().toLocaleDateString('es-GT', { day: 'numeric', month: 'long', year: 'numeric' })}  ·  Sistema Toro`, X, H - 34, { width: ANCHO, align: 'center', lineBreak: false });
  doc.end();
}

// Título de sección con chip de gradiente violeta (estilo CleanMyMac)
function encabezadoSeccion(doc, titulo, y, x, gradFn, T) {
  doc.roundedRect(x, y, 16, 16, 5).fill(gradFn(x, y, x + 16, y + 16));
  doc.fill(T.texto).font('Helvetica-Bold').fontSize(12).text(titulo, x + 24, y + 2);
  return y + 24;
}

// Cabecera de tabla con fondo de gradiente violeta y texto blanco
function cabeceraTabla(doc, cols, y, x, ancho, gradFn) {
  doc.roundedRect(x, y, ancho, 18, 5).fill(gradFn(x, y, x + ancho, y));
  doc.fill('#ffffff').font('Helvetica-Bold').fontSize(8);
  for (const c of cols) doc.text(c.t, c.x, y + 5, { width: c.w, align: c.align || 'left' });
  return y + 23;
}

// Salta de página si no cabe el siguiente bloque
function nuevaPaginaSi(doc, y, alto, fondo) {
  if (y + alto > fondo) { doc.addPage(); return 60; }
  return y;
}

// ── Cotización con plantilla editable (estilo CleanMyMac, gradientes y tema) ──
// opciones: { tema: 'claro'|'oscuro', logoBuffer: Buffer|null }
export function generarPDFCotizacionPlantilla(cotizacion, plantilla, opciones, res) {
  const { tema = 'claro', logoBuffer = null, emisor = null } = opciones || {};
  const oscuro = tema === 'oscuro';
  const T = oscuro
    ? { bg: '#0a0a0a', card: '#171717', borde: '#2a2a2a', texto: '#f5f5f5', tenue: '#a3a3a3', linea: '#262626', zebra: '#1c1c1c' }
    : { bg: '#ffffff', card: '#ffffff', borde: '#e5e5e5', texto: '#171717', tenue: '#737373', linea: '#efefef', zebra: '#f8f8f8' };

  // Gradientes de la plantilla (inicio → fin) con respaldos
  const pr1 = plantilla?.colorPrimario || NARANJA, pr2 = plantilla?.colorPrimario2 || pr1;
  const se1 = plantilla?.colorSecundario || NEGRO, se2 = plantilla?.colorSecundario2 || se1;
  const ac1 = plantilla?.colorAcento || '#22c55e', ac2 = plantilla?.colorAcento2 || ac1;

  const s = simbolo(cotizacion.moneda);
  const total = cotizacion.lineas.reduce((acc, l) => acc + Number(l.cantidad) * Number(l.precioUnitario), 0);
  const { base, iva } = calcularImpuestos(total);

  const doc = new PDFDocument({ size: 'LETTER', margin: 40, font: path.join(FONT_DIR, 'Inter-Regular.ttf') });
  registrarInter(doc);
  const W = doc.page.width, H = doc.page.height;
  const X = 40, ANCHO = W - 80;
  const FONDO = H - 95; // límite antes del footer
  const grad = (x1, y1, x2, y2, c1, c2) => doc.linearGradient(x1, y1, x2, y2).stop(0, c1).stop(1, c2);

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${cotizacion.numero}.pdf"`);
  doc.pipe(res);

  const pintarFondo = () => doc.rect(0, 0, W, H).fill(T.bg);
  pintarFondo();

  // 1. Header con gradiente (colorPrimario)
  const hH = 96;
  doc.rect(0, 0, W, hH).fill(grad(0, 0, W, hH, pr1, pr2));
  const th = textoSobre(pr1);
  if (logoBuffer) {
    try { doc.image(logoBuffer, X, 28, { fit: [150, 44] }); } catch { doc.fill(th).font('Times-Bold').fontSize(24).text('Toro', X, 34); }
  } else {
    doc.fill(th).font('Times-Bold').fontSize(24).text('Toro', X, 34);
  }
  doc.fill(th).font('Helvetica-Bold').fontSize(18).text('COTIZACIÓN', 0, 32, { align: 'right', width: W - X, characterSpacing: 3 });
  doc.fill(th).font('Helvetica').fontSize(9.5).fillOpacity(0.9)
    .text(`${cotizacion.numero}`, 0, 58, { align: 'right', width: W - X })
    .text(new Date(cotizacion.fecha).toLocaleDateString('es-GT', { day: 'numeric', month: 'long', year: 'numeric' }), 0, 71, { align: 'right', width: W - X });
  doc.fillOpacity(1);

  // 2. Cliente y proyecto
  let y = hH + 22;
  doc.fill(T.tenue).font('Helvetica-Bold').fontSize(8).text('CLIENTE', X, y, { characterSpacing: 1 });
  y += 12;
  doc.fill(T.texto).font('Helvetica-Bold').fontSize(13).text(cotizacion.cliente.nombre, X, y);
  y += 18;
  if (cotizacion.proyectoNombre) { doc.font('Helvetica-Bold').fontSize(10).fill(T.texto).text(cotizacion.proyectoNombre, X, y); y += 14; }
  if (cotizacion.descripcion) { doc.font('Helvetica').fontSize(9).fill(T.tenue).text(cotizacion.descripcion, X, y, { width: ANCHO }); y = doc.y + 4; }
  y += 12;

  // 3. Tabla de servicios (cabecera con gradiente, esquinas redondeadas)
  const colPrecioX = X + ANCHO - 90;
  doc.roundedRect(X, y, ANCHO, 22, 6).fill(grad(X, y, X + ANCHO, y, pr1, pr2));
  doc.fill(th).font('Helvetica-Bold').fontSize(9)
    .text('SERVICIO', X + 10, y + 7, { characterSpacing: 1 })
    .text('PRECIO', colPrecioX, y + 7, { width: 80, align: 'right', characterSpacing: 1 });
  y += 30;
  let fila = 0;
  for (const l of cotizacion.lineas) {
    y = saltoCotiz(doc, y, 40, FONDO, T, pintarFondo);
    const totalLinea = Number(l.cantidad) * Number(l.precioUnitario);
    const anchoTexto = colPrecioX - X - 18;
    const alturaPrev = (l.detalle ? doc.heightOfString(l.detalle, { width: anchoTexto }) : 0) + 16;
    if (fila % 2 === 1) doc.roundedRect(X, y - 4, ANCHO, alturaPrev, 4).fill(T.zebra);
    doc.fill(T.texto).font('Helvetica-Bold').fontSize(10).text(l.descripcion, X + 10, y, { width: anchoTexto });
    let yLinea = doc.y;
    if (l.detalle) {
      doc.fill(T.tenue).font('Helvetica').fontSize(9).text(l.detalle, X + 10, yLinea + 2, { width: anchoTexto });
      yLinea = doc.y;
    }
    doc.fill(T.texto).font('Helvetica-Bold').fontSize(10).text(`${s}${fmt(totalLinea)}`, colPrecioX, y, { width: 80, align: 'right' });
    y = Math.max(yLinea, y + 14) + 8;
    fila += 1;
  }
  y += 6;

  // 4. Incluye / No incluye con chips de ícono (gradiente sutil)
  const bloque = (titulo, texto, c1, c2, tipo) => {
    if (!texto) return;
    y = saltoCotiz(doc, y, 60, FONDO, T, pintarFondo);
    doc.roundedRect(X, y, 16, 16, 5).fill(grad(X, y, X + 16, y + 16, c1, c2));
    doc.lineWidth(1.4).strokeColor('#ffffff');
    if (tipo === 'check') { doc.moveTo(X + 4, y + 8.5).lineTo(X + 7, y + 11.5).lineTo(X + 12, y + 5).stroke(); }
    else { doc.moveTo(X + 5, y + 5).lineTo(X + 11, y + 11).stroke(); doc.moveTo(X + 11, y + 5).lineTo(X + 5, y + 11).stroke(); }
    doc.lineWidth(1);
    doc.fill(T.texto).font('Helvetica-Bold').fontSize(10).text(titulo, X + 24, y + 2, { characterSpacing: 1 });
    y = doc.y + 2;
    doc.fill(T.tenue).font('Helvetica').fontSize(9).text(texto, X + 24, y, { width: ANCHO - 24 });
    y = doc.y + 10;
  };
  bloque('INCLUYE', cotizacion.incluye, ac1, ac2, 'check');
  bloque('NO INCLUYE', cotizacion.noIncluye, se1, se2, 'x');

  // 5. Total destacado (tarjeta con gradiente de acento)
  y = saltoCotiz(doc, y, 70, FONDO, T, pintarFondo);
  y += 4;
  doc.fill(T.tenue).font('Helvetica').fontSize(9)
    .text(`Base imponible: ${s}${fmt(base)}    ·    IVA (12%) incluido: ${s}${fmt(iva)}`, X, y, { width: ANCHO, align: 'right' });
  y += 18;
  const anchoTotal = 240, altoTotal = 38;
  doc.roundedRect(X + ANCHO - anchoTotal, y, anchoTotal, altoTotal, 10).fill(grad(X + ANCHO - anchoTotal, y, X + ANCHO, y + altoTotal, ac1, ac2));
  const tt = textoSobre(ac1);
  doc.fill(tt).font('Helvetica-Bold').fontSize(14)
    .text('TOTAL', X + ANCHO - anchoTotal + 16, y + 12)
    .text(`${s}${fmt(total)}`, X + ANCHO - anchoTotal, y + 12, { width: anchoTotal - 16, align: 'right' });
  y += altoTotal + 16;

  // 6. Términos y condiciones
  if (plantilla?.textoTerminos) {
    y = saltoCotiz(doc, y, 70, FONDO, T, pintarFondo);
    doc.fill(pr1).font('Helvetica-Bold').fontSize(9).text('TÉRMINOS Y CONDICIONES', X, y, { characterSpacing: 1 });
    y = doc.y + 3;
    doc.fill(T.tenue).font('Helvetica').fontSize(8.5).text(plantilla.textoTerminos, X, y, { width: ANCHO });
    y = doc.y + 8;
  }
  if (cotizacion.notas) {
    y = saltoCotiz(doc, y, 30, FONDO, T, pintarFondo);
    doc.fill(T.tenue).font('Helvetica-Oblique').fontSize(8.5).text(cotizacion.notas, X, y, { width: ANCHO });
  }

  // 7. Footer con gradiente (colorPrimario) — datos bancarios y contacto
  const altoFooter = 72;
  const yFooter = H - altoFooter;
  doc.page.margins.bottom = 0;
  doc.rect(0, yFooter, W, altoFooter).fill(grad(0, yFooter, W, H, pr1, pr2));
  const fc = textoSobre(pr1);
  const bancarios = [];
  if (plantilla?.bancoNombre) bancarios.push(plantilla.bancoNombre + (plantilla.bancoMoneda ? ` · ${plantilla.bancoMoneda}` : ''));
  if (plantilla?.bancoCuentaNombre) bancarios.push(plantilla.bancoCuentaNombre);
  if (plantilla?.bancoCuentaNumero) bancarios.push(`Cuenta: ${plantilla.bancoCuentaNumero}`);
  // Columna derecha: contacto de la plantilla + dirección de Toro (máx. 3 líneas: cabe en el footer)
  const contacto = [plantilla?.contactoTelefono, plantilla?.contactoEmail, plantilla?.contactoWeb, emisor?.direccion].filter(Boolean).slice(0, 3);
  doc.fill(fc).font('Helvetica-Bold').fontSize(8).text('DATOS BANCARIOS', X, yFooter + 14, { characterSpacing: 1 });
  doc.font('Helvetica').fontSize(8.5).fillOpacity(0.92).text(bancarios.join('\n') || '—', X, yFooter + 26, { width: ANCHO / 2 - 10, lineBreak: false });
  doc.fillOpacity(1).font('Helvetica-Bold').fontSize(8).text(lineaEmisor(emisor).toUpperCase(), X + ANCHO / 2, yFooter + 14, { width: ANCHO / 2, align: 'right', characterSpacing: 1 });
  doc.font('Helvetica').fontSize(8.5).fillOpacity(0.92).text(contacto.join('\n') || '—', X + ANCHO / 2, yFooter + 26, { width: ANCHO / 2, align: 'right', lineBreak: false });
  doc.fillOpacity(1);

  doc.end();
}

// Salto de página para la cotización: repinta el fondo del tema en la nueva página
function saltoCotiz(doc, y, alto, fondo, T, pintarFondo) {
  if (y + alto > fondo) { doc.addPage(); pintarFondo(); return 50; }
  return y;
}

const REP_1 = '#7c3aed', REP_2 = '#4c1d95';

// Reporte de Flujo de Caja anual (KPIs + tabla mensual + gráfica), tema claro/oscuro.
export function generarPDFFlujoCaja(meses, opciones, res) {
  const { tema = 'claro', logoBuffer = null, anio = new Date().getFullYear(), empresaNombre = '' } = opciones || {};
  const oscuro = tema === 'oscuro';
  const T = oscuro
    ? { bg: '#0a0a0a', card: '#171717', borde: '#2a2a2a', texto: '#f5f5f5', tenue: '#a3a3a3', linea: '#262626', zebra: '#1c1c1c' }
    : { bg: '#ffffff', card: '#ffffff', borde: '#e5e5e5', texto: '#171717', tenue: '#737373', linea: '#efefef', zebra: '#f8f8f8' };
  const qM = (x) => `Q${fmt(x)}`;
  const sum = (k) => meses.reduce((s, m) => s + m[k], 0);
  const cobrado = sum('cobrado'), egresos = sum('totalEgresos'), ganancia = cobrado - egresos;
  const conIng = meses.filter((m) => m.cobrado > 0);
  const margenProm = conIng.length ? conIng.reduce((s, m) => s + m.margen, 0) / conIng.length : 0;
  const saldoFinal = meses[meses.length - 1]?.saldoAcumulado || 0;
  const colMargen = (v) => (v < 20 ? SEM_ROJO : v <= 40 ? SEM_AMARILLO : SEM_VERDE);

  const doc = new PDFDocument({ size: 'LETTER', margin: 40 });
  const W = doc.page.width, H = doc.page.height, X = 40, ANCHO = W - 80;
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="flujo-caja-${anio}.pdf"`);
  doc.pipe(res);
  doc.rect(0, 0, W, H).fill(T.bg);
  const grad = (x1, y1, x2, y2) => doc.linearGradient(x1, y1, x2, y2).stop(0, REP_1).stop(1, REP_2);

  // Barra superior
  let y = 36;
  if (logoBuffer) { try { doc.image(logoBuffer, X, y - 4, { fit: [120, 30] }); } catch { /* ignore */ } }
  else { doc.circle(X + 9, y + 8, 9).fill(NARANJA); doc.fill(T.texto).font('Helvetica-Bold').fontSize(13).text('Sistema Toro', X + 24, y + 1); }
  doc.fill(T.tenue).font('Helvetica').fontSize(8.5)
    .text('Reporte de flujo de caja', 0, y - 2, { width: W - X, align: 'right' })
    .text(new Date().toLocaleDateString('es-GT', { day: 'numeric', month: 'long', year: 'numeric' }), 0, y + 9, { width: W - X, align: 'right' });
  y += 32;

  // Header
  const hH = 46;
  doc.roundedRect(X, y, ANCHO, hH, 14).fill(grad(X, y, X + ANCHO, y + hH));
  doc.fill('#ffffff').font('Helvetica-Bold').fontSize(17).text(`Reporte de Flujo de Caja ${anio}`, X + 16, y + 9, { width: ANCHO - 32, lineBreak: false });
  doc.fill('rgba(255,255,255,0.85)').font('Helvetica').fontSize(9).text(empresaNombre, X + 16, y + 29, { width: ANCHO - 32, lineBreak: false });
  y += hH + 12;

  // KPIs
  const cols = 4, gap = 9, cardW = (ANCHO - gap * (cols - 1)) / cols, cardH = 52;
  const kpis = [
    { label: 'Total cobrado año', valor: qM(cobrado), sub: 'Ingresos reales', color: SEM_VERDE },
    { label: 'Total egresos año', valor: qM(egresos), sub: 'Costos + IVA + ISR', color: SEM_ROJO },
    { label: 'Ganancia neta año', valor: qM(ganancia), sub: 'Utilidad neta real', color: ganancia >= 0 ? SEM_VERDE : SEM_ROJO },
    { label: 'Margen promedio', valor: `${fmt(margenProm)}%`, sub: 'Margen neto promedio', color: colMargen(margenProm) },
  ];
  kpis.forEach((k, i) => tarjetaKPI(doc, X + i * (cardW + gap), y, cardW, cardH, T, k));
  y += cardH + 14;

  // Tabla mensual
  y = encabezadoSeccion(doc, 'Detalle mensual', y, X, grad, T);
  const headers = ['Mes', 'Cobrado', 'P.cobrar', 'C.fijos', 'C.dir', 'IVA', 'ISR', 'Ganancia', 'Margen', 'Saldo'];
  const wNum = (ANCHO - 36) / 9;
  const colX = (i) => (i === 0 ? X + 4 : X + 36 + (i - 1) * wNum);
  // cabecera
  doc.roundedRect(X, y, ANCHO, 16, 4).fill(grad(X, y, X + ANCHO, y));
  doc.fill('#ffffff').font('Helvetica-Bold').fontSize(6.8);
  headers.forEach((h, i) => doc.text(h, i === 0 ? colX(0) : colX(i) - 2, y + 5, { width: i === 0 ? 32 : wNum, align: i === 0 ? 'left' : 'right' }));
  y += 19;
  const fila = (vals, { bold, bg, color } = {}) => {
    if (bg) doc.rect(X, y - 2, ANCHO, 14).fill(bg);
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(6.8);
    vals.forEach((v, i) => {
      doc.fill(i === 8 && color ? color : (color && bold ? T.texto : T.texto));
      if (i === 0) doc.fill(T.texto).text(v, colX(0), y, { width: 60, lineBreak: false });
      else { doc.fill(v.color || T.texto).text(v.t, colX(i) - 2, y, { width: wNum, align: 'right' }); }
    });
    y += 14;
  };
  meses.forEach((m) => {
    fila([
      MESES_PDF[m.mes - 1].slice(0, 3) + (m.proyectado ? '*' : ''),
      { t: qM(m.cobrado), color: SEM_VERDE },
      { t: qM(m.porCobrar), color: NARANJA },
      { t: qM(m.costosFijos), color: T.tenue },
      { t: qM(m.costosDirectos), color: T.tenue },
      { t: qM(m.iva), color: SEM_ROJO },
      { t: qM(m.isr), color: SEM_ROJO },
      { t: qM(m.ganancia), color: m.ganancia >= 0 ? SEM_VERDE : SEM_ROJO },
      { t: m.cobrado > 0 ? `${fmt(m.margen)}%` : '-', color: m.cobrado > 0 ? colMargen(m.margen) : T.tenue },
      { t: qM(m.saldoAcumulado), color: m.saldoAcumulado >= 0 ? SEM_VERDE : SEM_ROJO },
    ], { bg: m.proyectado ? T.zebra : null });
  });
  doc.moveTo(X, y - 1).lineTo(X + ANCHO, y - 1).strokeColor(T.linea).lineWidth(1).stroke();
  y += 2;
  fila([
    'TOTAL',
    { t: qM(cobrado), color: SEM_VERDE }, { t: qM(sum('porCobrar')), color: NARANJA },
    { t: qM(sum('costosFijos')), color: T.tenue }, { t: qM(sum('costosDirectos')), color: T.tenue },
    { t: qM(sum('iva')), color: SEM_ROJO }, { t: qM(sum('isr')), color: SEM_ROJO },
    { t: qM(ganancia), color: ganancia >= 0 ? SEM_VERDE : SEM_ROJO },
    { t: cobrado > 0 ? `${fmt(ganancia / cobrado * 100)}%` : '-', color: cobrado > 0 ? colMargen(ganancia / cobrado * 100) : T.tenue },
    { t: qM(saldoFinal), color: saldoFinal >= 0 ? SEM_VERDE : SEM_ROJO },
  ], { bold: true });
  y += 8;

  // Gráfica: barras cobrado/egresos + línea saldo
  y = encabezadoSeccion(doc, 'Cobrado vs egresos · saldo acumulado', y, X, grad, T);
  const px = X + 8, pw = ANCHO - 16, ph = 120, py0 = y, base = py0 + ph;
  const maxBar = Math.max(1, ...meses.map((m) => Math.max(m.cobrado, m.totalEgresos)));
  const saldos = meses.map((m) => m.saldoAcumulado);
  const sMin = Math.min(0, ...saldos), sMax = Math.max(1, ...saldos);
  const gw = pw / 12;
  doc.moveTo(px, base).lineTo(px + pw, base).strokeColor(T.linea).lineWidth(1).stroke();
  meses.forEach((m, i) => {
    const cx = px + i * gw;
    const bw = gw * 0.3;
    const hc = (m.cobrado / maxBar) * ph, he = (m.totalEgresos / maxBar) * ph;
    doc.rect(cx + gw * 0.18, base - hc, bw, hc).fill(SEM_VERDE);
    doc.rect(cx + gw * 0.52, base - he, bw, he).fill(SEM_ROJO);
    doc.fill(T.tenue).font('Helvetica').fontSize(6).text(MESES_PDF[m.mes - 1].slice(0, 3), cx, base + 3, { width: gw, align: 'center' });
  });
  // línea saldo
  const sy = (v) => base - ((v - sMin) / (sMax - sMin || 1)) * ph;
  let prev = null;
  meses.forEach((m, i) => {
    const cx = px + i * gw + gw / 2;
    const yy = sy(m.saldoAcumulado);
    if (prev) doc.moveTo(prev.x, prev.y).lineTo(cx, yy).strokeColor(NARANJA).lineWidth(1.5).stroke();
    doc.circle(cx, yy, 1.8).fill(NARANJA);
    prev = { x: cx, y: yy };
  });
  y = base + 16;
  // leyenda
  const leyenda = [['Cobrado', SEM_VERDE], ['Egresos', SEM_ROJO], ['Saldo acumulado', NARANJA]];
  let lx = X + 8;
  leyenda.forEach(([t, c]) => { doc.rect(lx, y, 9, 9, 2).fill(c); doc.fill(T.tenue).font('Helvetica').fontSize(8).text(t, lx + 13, y + 1); lx += 13 + doc.widthOfString(t) + 18; });

  // Footer
  doc.page.margins.bottom = 0;
  doc.fill(T.tenue).font('Helvetica').fontSize(7.5)
    .text(`Reporte generado el ${new Date().toLocaleDateString('es-GT', { day: 'numeric', month: 'long', year: 'numeric' })}  ·  Sistema Toro`, X, H - 30, { width: ANCHO, align: 'center', lineBreak: false });
  if (meses.some((m) => m.proyectado)) doc.text('* mes en curso (incluye proyección de lo por cobrar)', X, H - 42, { width: ANCHO, align: 'center', lineBreak: false });
  doc.end();
}
