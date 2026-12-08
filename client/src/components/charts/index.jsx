// Lenguaje visual compartido para gráficas (Recharts).
// Hoy lo consume GraficasMarketing; el Dashboard mantiene su propia copia por ahora
// (deuda menor aceptada para no reintroducir riesgo en lo recién verificado).
import { useTema } from '../../context/TemaContext';

// Tokens de tema para gráficas: superficie (relleno de dots = "relieve"), color de
// ejes, color de grilla, y si corresponde animar (respeta prefers-reduced-motion).
export function useChartTheme() {
  const { oscuro } = useTema();
  const SUP = oscuro ? '#1f1214' : '#ffffff';        // superficie (relleno de los puntos = "relieve")
  const EJE = oscuro ? '#a3a3a3' : '#94a3b8';        // ticks de ejes
  const GRID = oscuro ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.06)';
  const sinMovimiento = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const animar = !sinMovimiento;
  return { oscuro, SUP, EJE, GRID, animar };
}

// Tarjeta de tooltip: superficie translúcida + borde + sombra flotante. Theme-aware.
const CLASE_TOOLTIP = 'rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white/95 dark:bg-neutral-900/95 backdrop-blur-sm shadow-flotante px-3 py-2 text-xs';
export function TooltipCard({ children }) {
  return <div className={CLASE_TOOLTIP}>{children}</div>;
}

// Cuadrito de color de una serie.
export const Swatch = ({ color }) => (
  <span className="inline-block w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: color }} />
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
          <span className="flex items-center gap-1.5"><Swatch color={colores?.[it.name] || it.color} />{it.name}</span>
          <span className="font-semibold tabular-nums">{formato ? formato(it.value, it.name) : it.value}</span>
        </div>
      ))}
    </TooltipCard>
  );
}
