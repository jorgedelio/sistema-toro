// Red de seguridad para el `color` de KpiCard: si llega un hex "semáforo" de Tailwind
// (#22c55e, #ef4444…), que no pasa AA sobre el vidrio crema/vino, se traduce al token
// del mismo significado (success/warning/danger/info). Las páginas ya pasan
// var(--tg-…) directamente; esto solo cubre código nuevo que use hex por costumbre.
// (Los badges ya no traducen clases: usan `tono`.)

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
