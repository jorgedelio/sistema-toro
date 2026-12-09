import { useId, useState, useRef } from 'react';
import { Flotante, enfocarItem } from './ui/Capas';

// Autocomplete de cliente para formularios (p. ej. modal "Nueva oportunidad").
// value = clienteId (id) / ''. onChange recibe el id seleccionado (o '' al limpiar).
// A diferencia del combobox del Dashboard: sin opción "Consolidado" y sin sugerencias
// cuando el input está vacío. `required` activa la validación nativa del formulario.
export default function ClienteAutocomplete({ clientes, value, onChange, required, placeholder = 'Buscar cliente…' }) {
  const seleccionado = clientes.find((c) => String(c.id) === String(value));
  const [texto, setTexto] = useState('');
  const [abierto, setAbierto] = useState(false);
  const ref = useRef(null);
  const entrada = useRef(null);
  const silencio = useRef(false); // al devolver el foco al input tras cerrar, no reabrir
  const id = useId();

  // Cerrado → muestra el cliente elegido; abierto → lo que escribe el usuario.
  const mostrado = abierto ? texto : (seleccionado ? seleccionado.nombre : '');

  const q = texto.trim().toLowerCase();
  const resultados = q ? clientes.filter((c) => c.nombre.toLowerCase().includes(q)).slice(0, 8) : [];

  const cerrar = () => {
    setAbierto(false);
    silencio.current = true;
    setTimeout(() => { silencio.current = false; }, 100);
  };
  const elegir = (c) => { onChange(c.id); setTexto(''); cerrar(); };

  return (
    <div className="relative" ref={ref}>
      <input
        ref={entrada}
        role="combobox"
        aria-expanded={abierto && !!q}
        aria-controls={abierto && q ? id : undefined}
        aria-autocomplete="list"
        className="campo"
        placeholder={placeholder}
        value={mostrado}
        onChange={(e) => { setTexto(e.target.value); setAbierto(true); if (value) onChange(''); }}
        onFocus={() => { if (silencio.current) return; setTexto(''); setAbierto(true); }}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowDown' || !abierto || !q) return;
          e.preventDefault();
          enfocarItem(document.getElementById(id));
        }}
      />
      {/* Espejo oculto para conservar la validación "required" del formulario sobre el id */}
      {required && (
        <input
          className="sr-only" tabIndex={-1} aria-hidden="true"
          value={value || ''} required onChange={() => {}}
        />
      )}
      {abierto && q && (
        <Flotante ancla={ref} id={id} role="listbox" etiqueta="Clientes" ancho="ancla" enfocar={false} entrada={entrada} onCerrar={cerrar} className="max-h-64 p-1.5">
          {resultados.length === 0 ? (
            <div className="px-3 py-2 text-sm text-tg-muted">Sin resultados</div>
          ) : resultados.map((c) => (
            <button
              key={c.id}
              type="button"
              role="option"
              aria-selected={String(c.id) === String(value)}
              onMouseDown={(e) => { e.preventDefault(); elegir(c); }}
              onClick={(e) => { if (e.detail === 0) elegir(c); }}
              className={`tg-menu-item ${String(c.id) === String(value) ? 'font-semibold text-tg-accent-text' : ''}`}
            >{c.nombre}</button>
          ))}
        </Flotante>
      )}
    </div>
  );
}
