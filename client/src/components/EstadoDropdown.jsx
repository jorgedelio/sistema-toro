import { useState, useEffect, useRef } from 'react';
import { Badge } from './ui/Basicos';

// Tono semántico de cada estado de factura/cuota (Toro Glass: .tg-estado)
export const TONOS_ESTADO = {
  PAGADA: 'success',
  PENDIENTE: 'warning',
  ENVIADA: 'info',
  VENCIDA: 'danger',
};

// "PAGADA" → "Pagada" (el valor guardado no cambia)
const nombreEstado = (e) => (e ? e.charAt(0) + e.slice(1).toLowerCase() : e);

// Estados seleccionables en el dropdown inline (estilo Notion)
const ESTADOS_DROPDOWN = ['PENDIENTE', 'ENVIADA', 'PAGADA', 'VENCIDA'];

// Badge de estado clickeable que despliega un dropdown inline con los 4 estados.
export default function EstadoDropdown({ estado, onCambiar, editable }) {
  const [abierto, setAbierto] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!abierto) return;
    const fn = (e) => { if (ref.current && !ref.current.contains(e.target)) setAbierto(false); };
    window.addEventListener('mousedown', fn);
    return () => window.removeEventListener('mousedown', fn);
  }, [abierto]);
  if (!editable) return <Badge tono={TONOS_ESTADO[estado]}>{nombreEstado(estado)}</Badge>;
  return (
    <div className="relative inline-block" ref={ref}>
      <button type="button" title="Cambiar estado" aria-haspopup="listbox" aria-expanded={abierto} onClick={() => setAbierto((v) => !v)} className="inline-flex items-center min-h-[32px] rounded-full hover:opacity-80 transition">
        <Badge tono={TONOS_ESTADO[estado]}>{nombreEstado(estado)}</Badge>
      </button>
      {abierto && (
        <div className="tg-menu absolute z-20 mt-1 left-0 min-w-[160px] p-1">
          {ESTADOS_DROPDOWN.map((s) => (
            <button key={s} type="button"
              onClick={() => { setAbierto(false); if (s !== estado) onCambiar(s); }}
              className="tg-menu-item !min-h-[40px]">
              <Badge tono={TONOS_ESTADO[s]}>{nombreEstado(s)}</Badge>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
