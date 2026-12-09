import { useId, useState, useRef } from 'react';
import { X } from 'lucide-react';
import { Flotante, enfocarItem } from './ui/Capas';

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
  const entrada = useRef(null);
  const silencio = useRef(false); // al devolver el foco al input tras cerrar, no reabrir
  const id = useId();

  // Cerrado → muestra el cliente seleccionado; abierto → lo que escribe el usuario.
  const mostrado = abierto ? texto : (seleccionado ? seleccionado.nombre : '');

  const q = texto.trim().toLowerCase();
  const resultados = (q ? clientes.filter((c) => c.nombre.toLowerCase().includes(q)) : clientes).slice(0, 8);

  const cerrar = () => {
    setAbierto(false);
    silencio.current = true;
    setTimeout(() => { silencio.current = false; }, 100);
  };
  const elegir = (valor) => { onChange(valor); setTexto(''); cerrar(); };

  return (
    <div className="relative w-56" ref={ref}>
      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-tg-muted pointer-events-none"><IconoLupa /></span>
      <input
        ref={entrada}
        role="combobox"
        aria-expanded={abierto}
        aria-controls={abierto ? id : undefined}
        aria-autocomplete="list"
        aria-label="Cliente"
        className={`campo !rounded-full text-sm pl-9 ${seleccionado && !abierto ? 'pr-8' : ''}`}
        placeholder="Buscar cliente…"
        value={mostrado}
        onChange={(e) => { setTexto(e.target.value); setAbierto(true); }}
        onFocus={() => { if (silencio.current) return; setTexto(''); setAbierto(true); }}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowDown') return;
          e.preventDefault();
          if (!abierto) setAbierto(true);
          else enfocarItem(document.getElementById(id));
        }}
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
        <Flotante ancla={ref} id={id} role="listbox" etiqueta="Clientes" ancho="ancla" enfocar={false} entrada={entrada} onCerrar={cerrar} className="max-h-64 p-1">
          <button
            type="button"
            role="option"
            aria-selected={!value}
            onMouseDown={(e) => { e.preventDefault(); elegir(''); }}
            onClick={(e) => { if (e.detail === 0) elegir(''); }}
            className={`tg-menu-item !min-h-[36px] ${!value ? 'font-semibold text-tg-accent-text' : ''}`}
          >Consolidado (todos)</button>
          {resultados.map((c) => (
            <button
              key={c.id}
              type="button"
              role="option"
              aria-selected={String(c.id) === String(value)}
              onMouseDown={(e) => { e.preventDefault(); elegir(String(c.id)); }}
              onClick={(e) => { if (e.detail === 0) elegir(String(c.id)); }}
              className={`tg-menu-item !min-h-[36px] ${String(c.id) === String(value) ? 'font-semibold text-tg-accent-text' : ''}`}
            >{c.nombre}</button>
          ))}
          {q && resultados.length === 0 && <div className="px-3 py-1.5 text-sm text-tg-muted">Sin resultados.</div>}
        </Flotante>
      )}
    </div>
  );
}
