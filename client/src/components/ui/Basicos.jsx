import { useEffect, useState, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { moduloDePath } from '../../theme/modulos';

// Operaciones de la celda de resumen (patrón Notion), reutilizadas por las tablas
export const CALCULOS = {
  SUMA: { etiqueta: 'Suma', fn: (xs) => xs.reduce((s, x) => s + x, 0) },
  PROMEDIO: { etiqueta: 'Promedio', fn: (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0) },
  MINIMO: { etiqueta: 'Mínimo', fn: (xs) => (xs.length ? Math.min(...xs) : 0) },
  MAXIMO: { etiqueta: 'Máximo', fn: (xs) => (xs.length ? Math.max(...xs) : 0) },
};

// Disparador tipo Notion: muestra `children` y al hacer clic abre un menú para
// cambiar entre Suma / Promedio / Mínimo / Máximo.
export function CalcDropdown({ calculo, setCalculo, children }) {
  const [abierto, setAbierto] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (e) => { if (ref.current && !ref.current.contains(e.target)) setAbierto(false); };
    window.addEventListener('mousedown', fuera);
    return () => window.removeEventListener('mousedown', fuera);
  }, [abierto]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setAbierto((a) => !a)}
        className="block text-left rounded-md px-2 py-1 -mx-2 hover:bg-neutral-200/60 dark:hover:bg-neutral-800/60 transition"
        title="Cambiar cálculo"
      >
        {children}
      </button>
      {abierto && (
        <div className="absolute bottom-full left-0 mb-1 z-20 min-w-[140px] rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-lg py-1">
          {Object.entries(CALCULOS).map(([clave, { etiqueta }]) => (
            <button
              key={clave}
              type="button"
              onClick={() => { setCalculo(clave); setAbierto(false); }}
              className={`block w-full text-left px-3 py-1.5 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-900 ${clave === calculo ? 'text-[color:var(--accent-from)] font-semibold' : ''}`}
            >
              {etiqueta}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// Header de vista (FASE 4): banda con gradiente sutil del módulo + ícono y título grande.
// El ícono/acento se derivan de la ruta actual; se puede sobreescribir con props.
export function Titulo({ children, accion, icono }) {
  const { pathname } = useLocation();
  const mod = moduloDePath(pathname);
  return (
    <div className="encabezado relative overflow-hidden rounded-3xl px-5 py-4 sm:py-3.5 mb-5 flex flex-col gap-3 shrink-0 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      <div className="flex items-center gap-2.5 min-w-0 min-h-[2.75rem]">
        {icono ? (
          <span className="shrink-0 text-2xl" style={{ color: mod.from }}>{icono}</span>
        ) : (
          mod.Icono && <mod.Icono size={26} className="shrink-0" style={{ color: mod.from }} />
        )}
        <h1 className="!text-2xl sm:!text-titulo leading-tight truncate">{children}</h1>
      </div>
      {accion && <div className="shrink-0">{accion}</div>}
    </div>
  );
}

export function Modal({ abierto, titulo, onCerrar, children, ancho = 'max-w-lg' }) {
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onCerrar();
    if (abierto) window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [abierto, onCerrar]);

  if (!abierto) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-4 overflow-y-auto" onClick={onCerrar}>
      <div className={`tarjeta w-full ${ancho} mt-10 !bg-white dark:!bg-neutral-950`} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-titulo text-xl">{titulo}</h3>
          <button onClick={onCerrar} className="text-neutral-500 hover:text-toro-naranja dark:hover:text-toro-naranja-claro text-xl leading-none">×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Campo({ etiqueta, children }) {
  return (
    <div>
      <label className="etiqueta">{etiqueta}</label>
      {children}
    </div>
  );
}

export function Badge({ children, clase = '' }) {
  return <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${clase}`}>{children}</span>;
}

export function Tabla({ columnas, children, pie }) {
  return (
    <div className="tarjeta !p-0 overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-neutral-200 dark:border-neutral-800 text-left">
            {columnas.map((c, i) => (
              <th key={c || i} className="px-4 py-3 font-semibold text-neutral-600 dark:text-neutral-400 whitespace-nowrap">{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
        {pie && (
          <tfoot className="sticky bottom-0 bg-neutral-50 dark:bg-neutral-950 border-t-2 border-neutral-200 dark:border-neutral-800">
            {pie}
          </tfoot>
        )}
      </table>
    </div>
  );
}

export function Fila({ children, onClick }) {
  return (
    <tr
      onClick={onClick}
      className={`border-b border-neutral-100 dark:border-neutral-900 last:border-0 ${onClick ? 'cursor-pointer hover:bg-neutral-50 dark:hover:bg-neutral-900' : ''}`}
    >
      {children}
    </tr>
  );
}

export function Celda({ children, className = '' }) {
  return <td className={`px-4 py-3 ${className}`}>{children}</td>;
}

// Botones de acción por fila: editar (lápiz) y eliminar (basurero)
// Ícono de duplicar (Copy, line-icon — mismo tamaño que el resto de íconos)
export function IconoDuplicar() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="9" width="13" height="13" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

export function BotonesFila({ onEditar, onEliminar, onDuplicar }) {
  return (
    <div className="flex gap-1 justify-end items-center">
      {onDuplicar && (
        <button
          type="button"
          title="Duplicar"
          className="px-2 py-1 rounded-lg text-neutral-400 hover:text-toro-naranja dark:hover:text-toro-naranja-claro hover:bg-neutral-100 dark:hover:bg-neutral-900 transition"
          onClick={(e) => { e.stopPropagation(); onDuplicar(); }}
        ><IconoDuplicar /></button>
      )}
      {onEditar && (
        <button
          type="button"
          title="Editar"
          className="px-2 py-1 rounded-lg text-neutral-400 hover:text-toro-naranja dark:hover:text-toro-naranja-claro hover:bg-neutral-100 dark:hover:bg-neutral-900 transition"
          onClick={(e) => { e.stopPropagation(); onEditar(); }}
        >✎</button>
      )}
      {onEliminar && (
        <button
          type="button"
          title="Eliminar"
          className="px-2 py-1 rounded-lg text-neutral-400 hover:text-red-500 hover:bg-neutral-100 dark:hover:bg-neutral-900 transition"
          onClick={(e) => { e.stopPropagation(); onEliminar(); }}
        >🗑</button>
      )}
    </div>
  );
}

// Confirmación antes de eliminar
export function Confirmar({ abierto, mensaje, onCerrar, onConfirmar, pendiente, error }) {
  return (
    <Modal abierto={abierto} titulo="¿Eliminar?" onCerrar={onCerrar}>
      <div className="space-y-4">
        <ErrorAviso error={error} />
        <p className="text-sm">{mensaje || 'Esta acción no se puede deshacer.'}</p>
        <div className="flex justify-end gap-2">
          <button className="boton-secundario" onClick={onCerrar}>Cancelar</button>
          <button
            className="boton !bg-red-600"
            disabled={pendiente}
            onClick={onConfirmar}
          >
            {pendiente ? 'Eliminando…' : 'Sí, eliminar'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export function Cargando() {
  return <div className="p-8 text-center text-neutral-500">Cargando…</div>;
}

export function Vacio({ children }) {
  return <div className="p-8 text-center text-neutral-500 tarjeta">{children}</div>;
}

export function ErrorAviso({ error }) {
  if (!error) return null;
  return <div className="mb-3 px-3 py-2 rounded-lg bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300 text-sm">{error}</div>;
}
