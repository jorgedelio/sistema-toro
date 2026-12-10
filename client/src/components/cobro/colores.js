// Utilidades de color de la imagen de cobro (port del TORO Backoffice):
// contraste WCAG, tinta legible sobre un fondo y colores sugeridos a partir
// del logo del cliente.

export const hexRgb = (h) => {
  const s = String(h || '').replace('#', '');
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16) || 0);
};

/** Luminancia relativa (WCAG). */
export const luminancia = (h) => {
  const [r, g, b] = hexRgb(h).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export const contraste = (a, b) => {
  const x = luminancia(a), y = luminancia(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

/** Primer color preferido con contraste ≥ 4.5 sobre `fondo`; si no, blanco o casi negro. */
export const tinta = (fondo, ...preferidos) =>
  preferidos.find((c) => c && contraste(fondo, c) >= 4.5)
  || (contraste(fondo, '#ffffff') >= contraste(fondo, '#141414') ? '#ffffff' : '#141414');

/**
 * Sugiere c1 (oscuro, fondo), c2 (vivo, acento) y c3 (tarjeta) a partir de
 * una imagen ya cargada: reduce a 80 px, agrupa por color (descarta
 * transparentes y casi blancos), toma un oscuro (luminancia < 0.25) y uno
 * saturado (> 0.45). Devuelve null si no hay colores útiles.
 * @param {HTMLImageElement|ImageBitmap} img
 */
export function coloresDeImagen(img) {
  const ancho = img.width, alto = img.height;
  if (!ancho || !alto) return null;
  const k = Math.min(1, 80 / Math.max(ancho, alto));
  const w = Math.max(1, Math.round(ancho * k)), h = Math.max(1, Math.round(alto * k));
  const lienzo = document.createElement('canvas');
  lienzo.width = w; lienzo.height = h;
  const g = lienzo.getContext('2d');
  g.drawImage(img, 0, 0, w, h);
  const D = g.getImageData(0, 0, w, h).data;
  const grupos = {};
  for (let i = 0; i < D.length; i += 4) {
    if (D[i + 3] < 128) continue;
    const mx = Math.max(D[i], D[i + 1], D[i + 2]), mn = Math.min(D[i], D[i + 1], D[i + 2]);
    if (mx > 240 && mn > 240) continue;
    const clave = `${D[i] >> 4},${D[i + 1] >> 4},${D[i + 2] >> 4}`;
    const o = (grupos[clave] ||= { n: 0, r: 0, g: 0, b: 0, sat: mx ? (mx - mn) / mx : 0 });
    o.n++; o.r += D[i]; o.g += D[i + 1]; o.b += D[i + 2];
  }
  const lista = Object.values(grupos).filter((o) => o.n > 2)
    .map((o) => ({ hex: `#${[o.r, o.g, o.b].map((v) => Math.round(v / o.n).toString(16).padStart(2, '0')).join('')}`, n: o.n, sat: o.sat }))
    .sort((a, b) => b.n - a.n);
  if (!lista.length) return null;
  const distancia = (a, b) => { const x = hexRgb(a), y = hexRgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
  const unicos = [];
  lista.forEach((o) => { if (unicos.every((u) => distancia(u.hex, o.hex) > 60)) unicos.push(o); });
  const oscuro = unicos.filter((o) => luminancia(o.hex) < 0.25).sort((a, b) => b.n - a.n)[0];
  const vivo = unicos.filter((o) => o.sat > 0.45).sort((a, b) => b.n * b.sat - a.n * a.sat)[0];
  const c1 = (oscuro || unicos[0]).hex;
  const c2 = (vivo && vivo.hex !== c1 ? vivo : unicos.find((o) => o.hex !== c1) || unicos[0]).hex;
  const c3 = luminancia(c1) < 0.3 ? '#fdf8ef' : '#1c1c1c';
  return { c1, c2, c3 };
}
