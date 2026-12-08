// Tarjeta KPI compacta (estilo del detalle de Proyecto): etiqueta pequeña + valor,
// sin íconos. Opcionalmente borde destacado, color de valor (semáforo) y barra de progreso.
export default function KpiCard({ titulo, valor, sub, destacado, color, progreso, grande }) {
  const tamano = grande ? 'text-2xl' : destacado ? 'text-lg' : '';
  return (
    <div className={`tarjeta ${destacado ? '!border-[color:var(--accent-from)]' : ''}`}>
      <div className="text-xs text-neutral-500 mb-1">{titulo}</div>
      <div className={`font-bold ${tamano}`} style={color ? { color } : undefined}>{valor}</div>
      {progreso != null && (
        <div className="mt-2 h-1.5 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
          <div className="h-full rounded-full transition-all" style={{ width: `${Math.max(0, Math.min(100, progreso))}%`, background: color || 'var(--accent-from)' }} />
        </div>
      )}
      {sub && <div className="text-[11px] text-neutral-500 mt-0.5">{sub}</div>}
    </div>
  );
}
