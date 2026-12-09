import { useId, useState, useRef } from 'react';
import { Badge } from './ui/Basicos';
import { Flotante } from './ui/Capas';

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

// Badge de estado clickeable que despliega un dropdown con los 4 estados (en portal:
// en una fila cerca del borde inferior se abre hacia arriba).
export default function EstadoDropdown({ estado, onCambiar, editable }) {
  const [abierto, setAbierto] = useState(false);
  const ref = useRef(null);
  const id = useId();
  if (!editable) return <Badge tono={TONOS_ESTADO[estado]}>{nombreEstado(estado)}</Badge>;
  return (
    <div className="relative inline-block">
      <button ref={ref} type="button" title="Cambiar estado" aria-haspopup="menu" aria-expanded={abierto} aria-controls={abierto ? id : undefined} onClick={() => setAbierto((v) => !v)} className="inline-flex items-center min-h-[32px] rounded-full hover:opacity-80 transition">
        <Badge tono={TONOS_ESTADO[estado]}>{nombreEstado(estado)}</Badge>
      </button>
      {abierto && (
        <Flotante ancla={ref} id={id} role="menu" etiqueta="Estado" onCerrar={() => setAbierto(false)} className="min-w-[160px] p-1">
          {ESTADOS_DROPDOWN.map((s) => (
            <button key={s} type="button" role="menuitem"
              onClick={() => { setAbierto(false); if (s !== estado) onCambiar(s); }}
              className="tg-menu-item !min-h-[40px]">
              <Badge tono={TONOS_ESTADO[s]}>{nombreEstado(s)}</Badge>
            </button>
          ))}
        </Flotante>
      )}
    </div>
  );
}
