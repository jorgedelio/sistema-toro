import { useState, useEffect, useRef } from 'react';
import { Badge } from './ui/Basicos';

// Colores de cada estado de factura/cuota.
export const CLASES_ESTADO = {
  PAGADA: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300',
  PENDIENTE: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300',
  ENVIADA: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  VENCIDA: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
};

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
  if (!editable) return <Badge clase={CLASES_ESTADO[estado]}>{estado}</Badge>;
  return (
    <div className="relative inline-block" ref={ref}>
      <button type="button" title="Cambiar estado" onClick={() => setAbierto((v) => !v)} className="hover:opacity-80 transition">
        <Badge clase={CLASES_ESTADO[estado]}>{estado}</Badge>
      </button>
      {abierto && (
        <div className="absolute z-20 mt-1 left-0 min-w-[150px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 shadow-lg p-1">
          {ESTADOS_DROPDOWN.map((s) => (
            <button key={s} type="button"
              onClick={() => { setAbierto(false); if (s !== estado) onCambiar(s); }}
              className="flex w-full items-center px-2 py-1.5 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 transition">
              <Badge clase={CLASES_ESTADO[s]}>{s}</Badge>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
