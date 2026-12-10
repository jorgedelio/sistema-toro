// Imagen de cobro para WhatsApp: port casi literal de dibujarCobro() /
// dibujarMinimal() / temaDe() del TORO Backoffice (web/index.html), Canvas 2D.
// Es una pieza con la marca DEL CLIENTE, no UI de Sistema Toro: no sigue Toro
// Glass y sus colores/tipografías son los del original a propósito.
// Las medidas (px sobre un lienzo de 1080 de ancho) se copian tal cual para que
// la imagen coincida en contenido y proporciones con la del Backoffice.

import { contraste, tinta, hexRgb } from './colores';
import { desgloseCobro } from '../../utils/fiscal';

const FONT = '"Avenir Next",Poppins,system-ui,sans-serif';
const DIDOT = 'Didot,"Bodoni 72",Georgia,serif';

// Mensaje por defecto del equipo (texto exacto del Backoffice; el server
// devuelve el mismo en /config/finanzas → mensajeEquipoDefault).
export const ESTILOS = {
  MODERNO: { t: `900 66px ${FONT}`, tf: FONT, tw: 900, bw: 500, r: 32, up: true, pat: 'dots', sh: 12 },
  ELEGANTE: { t: `italic 400 72px ${DIDOT}`, tf: DIDOT, tw: 400, bw: 400, r: 6, up: false, pat: 'line', sh: 0 },
  DIVERTIDO: { t: '900 68px "Arial Rounded MT Bold","Avenir Next",sans-serif', tf: '"Arial Rounded MT Bold","Avenir Next",sans-serif', tw: 900, bw: 500, r: 56, up: true, pat: 'confeti', sh: 16 },
  MINIMAL: { t: `600 64px ${FONT}`, tf: FONT, tw: 700, bw: 400, r: 28, up: false, pat: '', sh: 0, min: true },
};

const rgba = (h, a) => `rgba(${hexRgb(h).join(',')},${a})`;

/** Tema de la imagen a partir de los colores y el estilo del cliente (temaDe). */
export function temaDe(c) {
  const pers = !!(c.colorMarca1 || c.colorMarca2 || c.colorMarca3 || c.estiloCobro || c.instagram);
  const bg = c.colorMarca1 || '#500711', acc = c.colorMarca2 || '#c84d19', card = c.colorMarca3 || '#f2d69d';
  const E = ESTILOS[c.estiloCobro] || ESTILOS.MODERNO;
  if (E.min) {
    const marca = [c.colorMarca2, c.colorMarca1, '#c84d19'].find((x) => x && contraste('#ffffff', x) >= 1.6 && x !== '#ffffff');
    return { pers, min: true, bg: '#ffffff', acc: marca, card: '#f4f4f2', ink: '#1a1a1a', cardInk: '#1a1a1a', accTxt: contraste('#ffffff', marca) >= 3 ? marca : '#1a1a1a', E };
  }
  const ink = tinta(bg, card, '#f2d69d');
  const cardInk = tinta(card, bg, '#500711');
  const accTxt = contraste(bg, acc) >= 3 ? acc : ink;
  return { pers, bg, acc, card, ink, cardInk, accTxt, E };
}

// ── utilidades de texto y fechas (iguales al Backoffice) ──
const simbolo = (moneda) => (moneda === 'USD' ? '$' : 'Q');
export const formatoQ = (n, moneda = 'GTQ') => (n < 0 ? '-' : '') + simbolo(moneda)
  + Math.abs(Number(n)).toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ini = (n) => String(n || '?').split(/\s+/).filter((w) => w.length > 2 || /^[A-Z]/.test(w)).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
const sum = (a, f) => a.reduce((t, x) => t + f(x), 0);
const saldo = (f) => Number(f.saldo);
// Concepto sin el mes final («Fee — marzo 2026» → «Fee»)
const sinMes = (s) => String(s).replace(/\s*[—–-]\s*[a-záéíóúñ]+( de)? \d{4}$/i, '');

// «Hoy» es el día de Guatemala (UTC-6). Un vencimiento, en cambio, es un día
// de calendario: se guarda a medianoche UTC (capturado a mano) o a medianoche
// GT (06:00Z, recurrentes) y en ambos casos su fecha UTC es el día correcto
// (igual que fechaDia en utils/formato). Pasarlo a GT lo corría un día atrás.
const OFFSET_GT = 6 * 3600000;
const diaGT = (f) => { const d = new Date(new Date(f).getTime() - OFFSET_GT); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };
const diaCuenta = (f) => { const d = new Date(f); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };
const fmt = (f) => new Date(diaCuenta(f) + 12 * 3600000).toLocaleDateString('es-GT', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const dias = (f, hoy) => Math.round((diaCuenta(f) - diaGT(hoy)) / 864e5);
const textoVence = (f, hoy) => { const n = dias(f, hoy); return n < 0 ? `venció ${fmt(f)}` : n === 0 ? 'vence hoy' : `vence ${fmt(f)}`; };
const mesDe = (hoy) => new Date(diaGT(hoy) + 12 * 3600000).toLocaleDateString('es-GT', { month: 'long', year: 'numeric', timeZone: 'UTC' });

function tx(g, t, x, y, ls = 0, align = 'left') {
  t = String(t);
  if (!ls) { g.textAlign = align; g.fillText(t, x, y); g.textAlign = 'left'; return; }
  if ('letterSpacing' in g) {
    g.letterSpacing = `${ls}px`; const w = g.measureText(t).width; g.textAlign = 'left';
    g.fillText(t, align === 'right' ? x - w + ls : x, y); g.letterSpacing = '0px'; return;
  }
  const ch = [...t], w = ch.reduce((a, c) => a + g.measureText(c).width + ls, 0) - ls;
  let cx = align === 'right' ? x - w : x; g.textAlign = 'left';
  ch.forEach((c) => { g.fillText(c, cx, y); cx += g.measureText(c).width + ls; });
}
const anchoTx = (g, t, ls = 0) => g.measureText(t).width + ls * Math.max(0, [...t].length - 1);
function envolverLs(g, t, maxW, ls) {
  const out = [];
  String(t).split('\n').forEach((par) => {
    let l = '';
    par.split(/\s+/).forEach((w) => { const p = l ? `${l} ${w}` : w; if (anchoTx(g, p, ls) > maxW && l) { out.push(l); l = w; } else l = p; });
    out.push(l);
  });
  return out;
}
function envolver(g, t, maxW) {
  const out = [];
  String(t).split('\n').forEach((par) => {
    let l = '';
    par.split(/\s+/).forEach((w) => { const p = l ? `${l} ${w}` : w; if (g.measureText(p).width > maxW && l) { out.push(l); l = w; } else l = p; });
    out.push(l);
  });
  return out;
}
function rrect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

const desglose = (cuentas) => {
  const d = desgloseCobro(cuentas.map((f) => ({ saldo: saldo(f), masIva: f.masIva })));
  return { iv: d.iva, t: d.total, sub: d.subtotal };
};

/**
 * Dibuja la imagen de cobro en `cv`.
 * @param {HTMLCanvasElement} cv
 * @param {object} c        cliente (nombre, instagram, colorMarca1-3, estiloCobro)
 * @param {object[]} cuentas cuentas con saldo: { id, concepto, fechaVencimiento, saldo, masIva, moneda }
 * @param {string} msg      mensaje del equipo
 * @param {{ deposito: object|null, whatsapp: string, logo: HTMLImageElement|null, hoy?: Date }} op
 */
export function dibujarCobro(cv, c, cuentas, msg, op) {
  const T = temaDe(c);
  const ctx = { ...op, hoy: op.hoy || new Date(), moneda: cuentas[0]?.moneda || 'GTQ' };
  if (T.min) return dibujarMinimal(cv, c, cuentas, msg, T, ctx);
  const Q = (n) => formatoQ(n, ctx.moneda);
  const dep = ctx.deposito || {};
  const W = 1080, P = 84, g = cv.getContext('2d'), E = T.E, lg = ctx.logo;
  const BF = E === ESTILOS.MODERNO ? FONT : E.tf === DIDOT ? FONT : E.tf;
  g.font = `${E.bw} 34px ${BF}`; const msgL = envolver(g, msg, W - 2 * P); const nC = Math.min(cuentas.length, 5);
  g.font = `700 38px ${BF}`; const nomL = envolver(g, `Hola, ${c.nombre}`, W - 2 * P).length;
  const DG = desglose(cuentas), bh0 = 190 + nC * 58 + (cuentas.length > 5 ? 50 : 0) + (DG.iv ? 150 : 0);
  const H = Math.max(1350, P + 250 + 148 + 26 + nomL * 48 + 6 + msgL.length * 48 + 34 + bh0 + 70 + 22 + 220 + 230);
  cv.width = W; cv.height = H;
  // fondo y patrón
  g.fillStyle = T.bg; g.fillRect(0, 0, W, H);
  if (E.pat === 'dots') { g.fillStyle = rgba(T.ink, 0.07); for (let y = 14; y < H; y += 32) for (let x = 14; x < W; x += 32) { g.beginPath(); g.arc(x, y, 2, 0, 7); g.fill(); } }
  if (E.pat === 'confeti') {
    let k = 7; const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 70; i++) { g.fillStyle = rgba(i % 2 ? T.acc : T.card, 0.22); g.beginPath(); g.arc(rnd() * W, rnd() * H, 4 + rnd() * 12, 0, 7); g.fill(); }
  }
  if (E.pat === 'line') { g.strokeStyle = rgba(T.ink, 0.35); g.lineWidth = 2; g.strokeRect(36, 36, W - 72, H - 72); }
  if (E.pat !== 'line') { g.fillStyle = T.acc; g.fillRect(0, 0, W, T.min ? 10 : 14); }
  g.textBaseline = 'alphabetic'; const L = 150;
  // logo del cliente
  const dibLogo = (lx, ly) => {
    g.save();
    if (T.min) { g.beginPath(); g.arc(lx + L / 2, ly + L / 2, L / 2, 0, 7); g.closePath(); } else rrect(g, lx, ly, L, L, Math.min(E.r, 40));
    g.fillStyle = lg ? '#fff' : T.card; g.fill(); g.clip();
    if (lg) {
      const k = T.min ? Math.max(L / lg.width, L / lg.height) : Math.min((L - 24) / lg.width, (L - 24) / lg.height);
      g.drawImage(lg, lx + (L - lg.width * k) / 2, ly + (L - lg.height * k) / 2, lg.width * k, lg.height * k);
    } else { g.fillStyle = T.cardInk; g.font = `900 56px ${BF}`; g.textAlign = 'center'; g.fillText(ini(c.nombre), lx + L / 2, ly + L / 2 + 20); g.textAlign = 'left'; }
    g.restore();
  };
  if (T.pers) {
    dibLogo(P, P - 6);
    g.font = `${E.tw} 40px ${E.tf}`; g.fillStyle = T.ink; let nl = c.nombre;
    while (g.measureText(nl).width > W - 2 * P - L - 40 && nl.length > 6) nl = nl.slice(0, -2);
    g.fillText(nl === c.nombre ? nl : `${nl}…`, P + L + 32, P + 60);
    if (c.instagram) { g.font = `600 30px ${BF}`; g.fillStyle = T.accTxt; g.fillText(`@${c.instagram}`, P + L + 32, P + 104); }
  } else {
    g.font = `900 84px ${FONT}`; g.fillStyle = T.acc; g.fillText('TORO', P + 5, P + 79); g.fillStyle = T.card; g.fillText('TORO', P, P + 74);
    g.font = `700 20px ${FONT}`; g.fillStyle = rgba(T.ink, 0.75); g.fillText('CONTENT FACTORY', P + 2, P + 110); dibLogo(W - P - L, P - 6);
  }
  // titular
  let y = P + 250; g.font = E.t; g.fillStyle = T.ink;
  (E.up ? ['¡GRACIAS POR SER', 'PARTE DE TORO!'] : ['¡Gracias por ser', 'parte de TORO!']).forEach((t) => { g.fillText(t, P, y); y += 78; });
  y += 22; g.font = `700 38px ${BF}`; g.fillStyle = T.ink; envolver(g, `Hola, ${c.nombre}`, W - 2 * P).forEach((t) => { g.fillText(t, P, y); y += 48; });
  y += 6; g.font = `${E.bw} 34px ${BF}`; g.fillStyle = rgba(T.ink, 0.88); msgL.forEach((t) => { g.fillText(t, P, y); y += 48; });
  // tarjeta de monto
  y += 34; const total = sum(cuentas, saldo), bh = bh0;
  if (E.sh) { rrect(g, P + E.sh, y + E.sh, W - 2 * P, bh, E.r); g.fillStyle = T.acc; g.fill(); }
  rrect(g, P, y, W - 2 * P, bh, E.r); g.fillStyle = T.card; g.fill();
  if (!E.sh) { g.strokeStyle = rgba(T.cardInk, 0.25); g.lineWidth = 2; g.stroke(); }
  g.fillStyle = T.cardInk; g.font = `800 24px ${BF}`;
  g.fillText(`PAGO DE ${mesDe(ctx.hoy)} · MONTO A PAGAR`.toUpperCase(), P + 40, y + 58);
  g.fillStyle = T.cardInk; g.font = `${E.tw === 400 ? '400' : E.tw === 500 ? '500' : '900'} 84px ${E.tf}`; g.fillText(Q(total), P + 40, y + 148);
  let yy = y + 150; g.font = `500 28px ${BF}`;
  cuentas.slice(0, 5).forEach((f) => {
    yy += 58; g.fillStyle = rgba(T.cardInk, 0.18); g.fillRect(P + 40, yy - 42, W - 2 * P - 80, 2);
    const n = dias(f.fechaVencimiento, ctx.hoy), v = textoVence(f.fechaVencimiento, ctx.hoy);
    g.fillStyle = T.cardInk; const full = `N.º ${f.id} · ${sinMes(f.concepto)}`; let con = full;
    while (g.measureText(con).width > W - 2 * P - 470 && con.length > 10) con = con.slice(0, -2);
    if (con !== full) con = `${con.trimEnd()}…`;
    g.fillText(con, P + 40, yy); g.font = `700 28px ${BF}`; g.textAlign = 'right'; g.fillText(Q(saldo(f)), W - P - 40, yy);
    g.font = `500 22px ${BF}`; g.fillStyle = n < 0 ? '#c0141f' : rgba(T.cardInk, 0.7); g.fillText(v, W - P - 250, yy); g.textAlign = 'left'; g.font = `500 28px ${BF}`;
  });
  if (cuentas.length > 5) { yy += 50; g.fillStyle = rgba(T.cardInk, 0.7); g.fillText(`y ${cuentas.length - 5} cuenta(s) más`, P + 40, yy); }
  if (DG.iv) {
    yy += 26; g.fillStyle = rgba(T.cardInk, 0.18); g.fillRect(P + 40, yy, W - 2 * P - 80, 2);
    [['Subtotal', DG.sub], ['IVA (12%)', DG.iv], ['Total a pagar', DG.t]].forEach(([k, v], i) => {
      yy += 42; g.font = `${i === 2 ? 700 : 500} 26px ${BF}`; g.fillStyle = i === 2 ? T.cardInk : rgba(T.cardInk, 0.75);
      g.fillText(k, P + 40, yy); g.textAlign = 'right'; g.fillText(Q(v), W - P - 40, yy); g.textAlign = 'left';
    });
  }
  // datos bancarios
  y += bh + 70; g.fillStyle = T.accTxt; g.font = `800 24px ${BF}`; g.fillText('DATOS PARA DEPOSITAR O TRANSFERIR', P, y); y += 22;
  const fil = [['Banco', dep.banco], ['Tipo de cuenta', dep.tipoCuenta], ['No. de cuenta', dep.numeroCuenta], ['A nombre de', dep.aNombreDe]];
  fil.forEach(([k, v], i) => {
    y += i === 2 ? 64 : 52; g.font = `600 26px ${BF}`; g.fillStyle = rgba(T.ink, 0.7); g.fillText(k, P, y);
    g.font = i === 2 ? `900 44px ${BF}` : `700 32px ${BF}`; g.fillStyle = v ? T.ink : '#ff6b5e';
    g.fillText(v || '(completar en Configuración → Finanzas)', P + 290, y);
  });
  // pie
  y = H - P - 40; g.fillStyle = rgba(T.ink, 0.2); g.fillRect(P, y - 70, W - 2 * P, 2); g.font = `600 28px ${BF}`; g.fillStyle = T.ink;
  g.fillText(ctx.whatsapp ? `Envíanos tu boleta al WhatsApp ${ctx.whatsapp}` : 'Envíanos tu boleta por este medio. ¡Gracias!', P, y - 18);
  g.font = `800 26px ${BF}`; g.fillStyle = T.accTxt; g.fillText('— EQUIPO TORO', P, y + 28);
  g.textAlign = 'right'; g.font = `600 24px ${BF}`; g.fillStyle = rgba(T.ink, 0.75);
  g.fillText(T.pers ? 'TORO Content Factory · torocontentfactory.com' : 'torocontentfactory.com', W - P, y + 28); g.textAlign = 'left';
  return cv;
}

function dibujarMinimal(cv, c, cuentas, msg, T, ctx) {
  const Q = (n) => formatoQ(n, ctx.moneda);
  const dep = ctx.deposito || {};
  const W = 1080, P = 100, g = cv.getContext('2d'), F = FONT, INK = '#161616', GRIS = '#6b6b66', SUAVE = '#9a9a94', LINEA = '#e7e7e3';
  const lg = ctx.logo;
  const mesT = mesDe(ctx.hoy).toUpperCase();
  // medidas
  g.font = `400 31px ${F}`; const msgL = envolverLs(g, msg, W - 2 * P, 0.2);
  g.font = `600 36px ${F}`; const holaL = envolverLs(g, `Hola, ${c.nombre}`, W - 2 * P, -0.3);
  const nC = Math.min(cuentas.length, 5), DG = desglose(cuentas);
  const cardH = 60 + 26 + 96 + 28 + nC * 62 + (cuentas.length > 5 ? 52 : 0) + 44 + (DG.iv ? 150 : 0);
  const L = 128, H = Math.max(1350, P + L + 96 + 2 * 76 + 56 + holaL.length * 48 + 18 + msgL.length * 48 + 64 + cardH + 92 + 40 + 4 * 62 + 20 + 170);
  cv.width = W; cv.height = H;
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H); g.fillStyle = T.acc; g.fillRect(0, 0, W, 8); g.textBaseline = 'alphabetic';
  // encabezado: logo, nombre y @
  let y = P; g.save(); g.beginPath(); g.arc(P + L / 2, y + L / 2, L / 2, 0, 7); g.closePath(); g.fillStyle = lg ? '#fff' : '#f1f1ee'; g.fill(); g.clip();
  if (lg) { const k = Math.max(L / lg.width, L / lg.height); g.drawImage(lg, P + (L - lg.width * k) / 2, y + (L - lg.height * k) / 2, lg.width * k, lg.height * k); } else { g.fillStyle = INK; g.font = `600 46px ${F}`; g.textAlign = 'center'; g.fillText(ini(c.nombre), P + L / 2, y + L / 2 + 16); g.textAlign = 'left'; }
  g.restore(); g.strokeStyle = LINEA; g.lineWidth = 2; g.beginPath(); g.arc(P + L / 2, y + L / 2, L / 2, 0, 7); g.stroke();
  const nx = P + L + 34; g.font = `600 38px ${F}`; g.fillStyle = INK; let nl = c.nombre;
  while (anchoTx(g, nl, -0.4) > W - P - nx && nl.length > 6) nl = nl.slice(0, -2);
  tx(g, nl === c.nombre ? nl : `${nl.trimEnd()}…`, nx, y + (c.instagram ? 58 : 76), -0.4);
  if (c.instagram) { g.font = `400 27px ${F}`; g.fillStyle = SUAVE; tx(g, `@${c.instagram}`, nx, y + 100, 0.3); }
  // titular
  y += L + 96 + 20; g.font = `600 68px ${F}`; g.fillStyle = INK; ['¡Gracias por ser', 'parte de TORO!'].forEach((t) => { tx(g, t, P - 2, y, -1.6); y += 78; });
  y += 44; g.font = `600 36px ${F}`; g.fillStyle = INK; holaL.forEach((t) => { tx(g, t, P, y, -0.3); y += 48; });
  y += 14; g.font = `400 31px ${F}`; g.fillStyle = GRIS; msgL.forEach((t) => { tx(g, t, P, y, 0.2); y += 48; });
  // tarjeta
  y += 40; const total = sum(cuentas, saldo); rrect(g, P, y, W - 2 * P, cardH, 26); g.fillStyle = '#f5f5f2'; g.fill();
  let cy = y + 60; g.font = `600 19px ${F}`; g.fillStyle = T.accTxt; tx(g, `PAGO DE ${mesT}`, P + 48, cy, 3.2); g.fillStyle = SUAVE; tx(g, 'MONTO A PAGAR', W - P - 48, cy, 3.2, 'right');
  cy += 26 + 96; g.font = `700 96px ${F}`; g.fillStyle = INK; tx(g, Q(total), P + 44, cy, -2.4); cy += 28;
  cuentas.slice(0, 5).forEach((f) => {
    g.fillStyle = LINEA; g.fillRect(P + 48, cy, W - 2 * P - 96, 2); cy += 44;
    const n = dias(f.fechaVencimiento, ctx.hoy), v = textoVence(f.fechaVencimiento, ctx.hoy);
    g.font = `400 26px ${F}`; g.fillStyle = INK; const full = `N.º ${f.id}  ·  ${sinMes(f.concepto)}`; let con = full;
    while (anchoTx(g, con, 0.2) > W - 2 * P - 470 && con.length > 10) con = con.slice(0, -2);
    tx(g, con === full ? con : `${con.trimEnd()}…`, P + 48, cy, 0.2);
    g.font = `400 21px ${F}`; g.fillStyle = n < 0 ? '#c0141f' : SUAVE; tx(g, v, W - P - 260, cy, 0.4, 'right');
    g.font = `600 26px ${F}`; g.fillStyle = INK; tx(g, Q(saldo(f)), W - P - 48, cy, 0.2, 'right'); cy += 18;
  });
  if (cuentas.length > 5) { cy += 40; g.font = `400 24px ${F}`; g.fillStyle = SUAVE; tx(g, `y ${cuentas.length - 5} cuenta(s) más`, P + 48, cy, 0.2); }
  if (DG.iv) {
    cy += 40; g.fillStyle = LINEA; g.fillRect(P + 48, cy, W - 2 * P - 96, 2);
    [['Subtotal', DG.sub, 0], ['IVA (12%)', DG.iv, 0], ['Total a pagar', DG.t, 1]].forEach(([k, v, b]) => {
      cy += 44; g.font = `${b ? 600 : 400} ${b ? 26 : 24}px ${F}`; g.fillStyle = b ? INK : GRIS; tx(g, k, P + 48, cy, 0.3); tx(g, Q(v), W - P - 48, cy, 0.2, 'right');
    });
  }
  // datos bancarios
  y += cardH + 92; g.font = `600 19px ${F}`; g.fillStyle = T.accTxt; tx(g, 'DATOS PARA DEPOSITAR O TRANSFERIR', P, y, 3.2); y += 20;
  [['Banco', dep.banco], ['Tipo de cuenta', dep.tipoCuenta], ['No. de cuenta', dep.numeroCuenta], ['A nombre de', dep.aNombreDe]].forEach(([k, v], i) => {
    y += i === 2 ? 66 : 56; g.font = `400 24px ${F}`; g.fillStyle = SUAVE; tx(g, k, P, y, 0.4);
    if (i === 2) { g.font = `700 44px ${F}`; g.fillStyle = v ? INK : '#c0141f'; tx(g, v || '(completar)', P + 300, y + 2, 2.2); } else { g.font = `500 29px ${F}`; g.fillStyle = v ? INK : '#c0141f'; tx(g, v || '(completar)', P + 300, y, 0.3); }
  });
  // pie
  y = H - P - 16; g.fillStyle = LINEA; g.fillRect(P, y - 84, W - 2 * P, 2); g.font = `400 26px ${F}`; g.fillStyle = INK;
  tx(g, ctx.whatsapp ? `Envíanos tu boleta al WhatsApp ${ctx.whatsapp}` : 'Envíanos tu boleta por este medio. ¡Gracias!', P, y - 30, 0.2);
  g.font = `600 19px ${F}`; g.fillStyle = T.accTxt; tx(g, 'EQUIPO TORO', P, y + 16, 3.2);
  g.font = `400 21px ${F}`; g.fillStyle = SUAVE; tx(g, 'torocontentfactory.com', W - P, y + 16, 0.8, 'right');
  return cv;
}

/**
 * Texto para WhatsApp (plantilla de «Copiar texto» del modal por cliente del
 * Backoffice), con la lista de cuentas incluidas.
 */
export function textoCobro(c, cuentas, deposito) {
  const dep = deposito || {};
  const moneda = cuentas[0]?.moneda || 'GTQ';
  const Q = (n) => formatoQ(n, moneda);
  const D = desglose(cuentas);
  return `Hola ${c.contacto || c.nombre}, ¡gracias por ser parte de TORO! Te compartimos el recordatorio de pago por ${Q(D.t)}`
    + `${D.iv ? ` = ${Q(D.sub)} + IVA 12% ${Q(D.iv)}` : ''} (${cuentas.map((f) => `N.º ${f.id} ${f.concepto}`).join('; ')}). `
    + `Puedes depositar o transferir a ${dep.banco || '[banco]'}, cuenta ${dep.tipoCuenta ? `${dep.tipoCuenta.toLowerCase()} ` : ''}${dep.numeroCuenta || '[número]'} `
    + `a nombre de ${dep.aNombreDe || '[titular]'}. Envíanos la boleta por este medio. ¡Gracias! — Equipo TORO`;
}

/** «TORO-cobro-{cliente}-{fecha}.png», como el Backoffice. */
export function nombreArchivo(c, hoy = new Date()) {
  const d = new Date(diaGT(hoy));
  return `TORO-cobro-${c.nombre.normalize('NFD').replace(/[^\w]+/g, '-')}-${d.toISOString().slice(0, 10)}.png`;
}
