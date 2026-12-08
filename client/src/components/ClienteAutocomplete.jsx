import { useState, useRef, useEffect } from 'react';

// Autocomplete de cliente para formularios (p. ej. modal "Nueva oportunidad").
// value = clienteId (id) / ''. onChange recibe el id seleccionado (o '' al limpiar).
// A diferencia del combobox del Dashboard: sin opción "Consolidado" y sin sugerencias
// cuando el input está vacío. `required` activa la validación nativa del formulario.
export default function ClienteAutocomplete({ clientes, value, onChange, required, placeholder = 'Buscar cliente…' }) {
  const seleccionado = clientes.find((c) => String(c.id) === String(value));
  const [texto, setTexto] = useState('');
  const [abierto, setAbierto] = useState(false);
  const ref = useRef(null);

  // Cerrado → muestra el cliente elegido; abierto → lo que escribe el usuario.
  const mostrado = abierto ? texto : (seleccionado ? seleccionado.nombre : '');

  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (e) => { if (ref.current && !ref.current.contains(e.target)) setAbierto(false); };
    window.addEventListener('mousedown', fuera);
    return () => window.removeEventListener('mousedown', fuera);
  }, [abierto]);

  const q = texto.trim().toLowerCase();
  const resultados = q ? clientes.filter((c) => c.nombre.toLowerCase().includes(q)).slice(0, 8) : [];

  const elegir = (c) => { onChange(c.id); setTexto(''); setAbierto(false); };

  return (
    <div className="relative" ref={ref}>
      <input
        className="campo"
        placeholder={placeholder}
        value={mostrado}
        onChange={(e) => { setTexto(e.target.value); setAbierto(true); if (value) onChange(''); }}
        onFocus={() => { setTexto(''); setAbierto(true); }}
        onKeyDown={(e) => { if (e.key === 'Escape') setAbierto(false); }}
      />
      {/* Espejo oculto para conservar la validación "required" del formulario sobre el id */}
      {required && (
        <input
          className="sr-only" tabIndex={-1} aria-hidden="true"
          value={value || ''} required onChange={() => {}}
        />
      )}
      {abierto && q && (
        <div className="absolute z-30 left-0 right-0 mt-1 max-h-64 overflow-y-auto rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-lg py-1">
          {resultados.length === 0 ? (
            <div className="px-3 py-1.5 text-sm text-neutral-500">Sin resultados</div>
          ) : resultados.map((c) => (
            <button
              key={c.id}
              type="button"
              onMouseDown={(e) => { e.preventDefault(); elegir(c); }}
              className={`block w-full text-left px-3 py-1.5 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-900 ${String(c.id) === String(value) ? 'text-[color:var(--accent-from)] font-semibold' : ''}`}
            >{c.nombre}</button>
          ))}
        </div>
      )}
    </div>
  );
}
