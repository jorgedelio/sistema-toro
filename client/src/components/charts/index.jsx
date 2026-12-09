// Lenguaje visual compartido para gráficas (Recharts) — Toro Glass.
// Lo consumen el Dashboard y Gráficas de Marketing. Los colores van en hex (no en
// var()) a propósito: Gráficas de Marketing se exporta con html2canvas, que
// rasteriza el SVG sin las variables CSS del documento.
import { useTema } from '../../context/TemaContext';

// Series de marca. Todas ≥ 3:1 contra la tarjeta de vidrio más desfavorable.
const SERIES = {
  claro:  { naranja: '#C84D19', vino: '#500711', oliva: '#7A6619', ocre: '#A8701A', tinta: '#5E3B33', exito: '#4A5A0E', peligro: '#A0260F' },
  oscuro: { naranja: '#E8703F', vino: '#E59AA6', oliva: '#CDBB5E', ocre: '#F2D69D', tinta: '#DCC6A2', exito: '#CDBB5E', peligro: '#FF9277' },
};

// Tokens de tema para gráficas: superficie (relleno de los puntos = "relieve"),
// texto de ejes (= --tg-muted, pasa AA), grilla punteada, series y si animar.
export function useChartTheme() {
  const { oscuro } = useTema();
  const SUP = oscuro ? '#2A0A10' : '#FBF3E4';
  const EJE = oscuro ? '#DCC6A2' : '#5E3B33';
  const GRID = oscuro ? 'rgba(242,214,157,0.18)' : 'rgba(80,7,17,0.16)';
  const COLORES = oscuro ? SERIES.oscuro : SERIES.claro;
  const sinMovimiento = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const animar = !sinMovimiento;
  // Props listas para Recharts
  const grid = { stroke: GRID, strokeDasharray: '3 4' };
  const eje = { tick: { fontSize: 11, fill: EJE }, axisLine: false, tickLine: false };
  const cursor = { stroke: EJE, strokeWidth: 1, strokeDasharray: '2 4' };
  const anim = { isAnimationActive: animar, animationDuration: 700, animationEasing: 'ease-out' };
  return { oscuro, SUP, EJE, GRID, COLORES, animar, grid, eje, cursor, anim };
}

// Tarjeta de tooltip: superficie sólida de vidrio (se lee sobre cualquier fondo).
export function TooltipCard({ children }) {
  return <div className="tg-tooltip">{children}</div>;
}

// Cuadrito de color de una serie.
export const Swatch = ({ color }) => (
  <span className="inline-block w-2.5 h-2.5 rounded-full shrink-0" style={{ background: color }} />
);

// Tooltip genérico de series: cabecera (label) + una fila por serie con swatch,
// nombre y valor alineado (tabular-nums).
// - `formato(valor, nombre)` → string a mostrar (ej. dinero, %, "x"). Sin él, valor crudo.
// - `colores` → mapa { nombreSerie: color } para forzar el swatch cuando el fill es un
//   gradiente (url(#...)) y `item.color` no sería un color usable.
export function TooltipSeries({ active, payload, label, formato, colores }) {
  if (!active || !payload?.length) return null;
  const items = payload.filter((p) => p.value != null);
  if (!items.length) return null;
  return (
    <TooltipCard>
      {label != null && label !== '' && <div className="font-semibold mb-1.5">{label}</div>}
      {items.map((it) => (
        <div key={it.name} className="flex items-center justify-between gap-5">
          <span className="flex items-center gap-1.5 text-tg-muted"><Swatch color={colores?.[it.name] || it.color} />{it.name}</span>
          <span className="font-semibold tabular-nums">{formato ? formato(it.value, it.name) : it.value}</span>
        </div>
      ))}
    </TooltipCard>
  );
}
