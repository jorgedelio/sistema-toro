import { useState, useRef, useEffect } from 'react';
import { X } from 'lucide-react';

const IconoLupa = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
  </svg>
);

// Combobox de búsqueda para el filtro de Cliente del Dashboard.
// value = clienteId ('' = Consolidado). onChange recibe el nuevo id (string) o ''.
export default function ClienteCombobox({ clientes, value, onChange }) {
  const seleccionado = clientes.find((c) => String(c.id) === String(value));
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState('');
  const ref = useRef(null);

  // Cerrado → muestra el cliente seleccionado; abierto → lo que escribe el usuario.
  const mostrado = abierto ? texto : (seleccionado ? seleccionado.nombre : '');

  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (e) => { if (ref.current && !ref.current.contains(e.target)) setAbierto(false); };
    window.addEventListener('mousedown', fuera);
    return () => window.removeEventListener('mousedown', fuera);
  }, [abierto]);

  const q = texto.trim().toLowerCase();
  const resultados = (q ? clientes.filter((c) => c.nombre.toLowerCase().includes(q)) : clientes).slice(0, 8);

  const elegir = (id) => { onChange(id); setTexto(''); setAbierto(false); };

  return (
    <div className="relative w-56" ref={ref}>
      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-tg-muted pointer-events-none"><IconoLupa /></span>
      <input
        aria-label="Cliente"
        className={`campo !rounded-full text-sm pl-9 ${seleccionado && !abierto ? 'pr-8' : ''}`}
        placeholder="Buscar cliente…"
        value={mostrado}
        onChange={(e) => { setTexto(e.target.value); setAbierto(true); }}
        onFocus={() => { setTexto(''); setAbierto(true); }}
        onKeyDown={(e) => { if (e.key === 'Escape') { setAbierto(false); e.currentTarget.blur(); } }}
      />
      {seleccionado && !abierto && (
        <button
          type="button"
          onMouseDown={(e) => { e.preventDefault(); elegir(''); }}
          className="absolute right-1 top-1/2 -translate-y-1/2 grid place-items-center w-8 h-8 rounded-full text-tg-muted hover:text-tg-ink hover:bg-tg-raised"
          title="Limpiar" aria-label="Limpiar selección"
        ><X className="w-4 h-4" aria-hidden="true" /></button>
      )}

      {abierto && (
        <div className="tg-menu absolute z-30 left-0 right-0 mt-1 max-h-64 overflow-y-auto p-1">
          <button
            type="button"
            onMouseDown={(e) => { e.preventDefault(); elegir(''); }}
            className={`tg-menu-item !min-h-[36px] ${!value ? 'font-semibold text-tg-accent-text' : ''}`}
          >Consolidado (todos)</button>
          {resultados.map((c) => (
            <button
              key={c.id}
              type="button"
              onMouseDown={(e) => { e.preventDefault(); elegir(String(c.id)); }}
              className={`tg-menu-item !min-h-[36px] ${String(c.id) === String(value) ? 'font-semibold text-tg-accent-text' : ''}`}
            >{c.nombre}</button>
          ))}
          {q && resultados.length === 0 && <div className="px-3 py-1.5 text-sm text-tg-muted">Sin resultados.</div>}
        </div>
      )}
    </div>
  );
}
