// Traducción de colores "semáforo" heredados a los tonos semánticos de Toro Glass.
//
// Muchas páginas todavía pasan hex de Tailwind (#22c55e, #ef4444, #f97316…) o clases
// (bg-green-100 text-green-700…) que no pasan AA sobre el vidrio crema/vino. En vez
// de reescribir cada página ahora, KpiCard y Badge las traducen acá al token del
// mismo significado (success/warning/danger/info), que sí pasa AA en ambos temas.

const VAR = {
  success: 'var(--tg-success)',
  warning: 'var(--tg-warning)',
  danger: 'var(--tg-danger)',
  info: 'var(--tg-info)',
};

function matiz(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (d < 0.08) return { gris: true };
  let h;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360 };
}

// Tono semántico de un hex: verde → success, ámbar/naranja → warning,
// rojo/rosa → danger, azul/violeta → info. Gris o desconocido → null.
export function tonoDeHex(hex) {
  const m = matiz(hex);
  if (!m || m.gris) return null;
  const { h } = m;
  if (h >= 75 && h < 170) return 'success';
  if (h >= 18 && h < 75) return 'warning';
  if (h < 18 || h >= 330) return 'danger';
  return 'info';
}

// Color CSS legible para un valor coloreado: el token del tono, o el color original
// si no es un semáforo reconocible (p. ej. ya es un var(--tg-…)).
export function colorSemantico(color) {
  if (!color) return undefined;
  if (String(color).startsWith('var(')) return color;
  const t = tonoDeHex(color);
  return t ? VAR[t] : color;
}

// Tono semántico de un string de clases Tailwind de badge ("bg-green-100 text-green-700…")
export function tonoDeClase(clase = '') {
  if (/\b(?:bg|text)-(green|emerald|lime|teal)-/.test(clase)) return 'success';
  if (/\b(?:bg|text)-(yellow|amber|orange)-/.test(clase)) return 'warning';
  if (/\b(?:bg|text)-(red|rose)-/.test(clase)) return 'danger';
  if (/\b(?:bg|text)-(blue|sky|indigo|cyan|violet|purple|pink|fuchsia)-/.test(clase)) return 'info';
  if (/toro-naranja/.test(clase)) return 'accent';
  return null;
}
