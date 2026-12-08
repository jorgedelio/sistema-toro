import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/client';
import { MODULOS, gradiente } from '../../theme/modulos';

function Lupa({ className = 'w-4 h-4' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" />
    </svg>
  );
}

function Spinner() {
  return <span className="w-4 h-4 rounded-full border-2 border-neutral-300 border-t-[color:var(--accent-from)] animate-spin shrink-0" aria-hidden="true" />;
}

export default function BusquedaGlobal() {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [abierto, setAbierto] = useState(false);
  const [movil, setMovil] = useState(false); // overlay de búsqueda en móvil
  const inputRef = useRef(null);

  // Debounce de 300ms antes de consultar
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  const { data, isFetching } = useQuery({
    queryKey: ['buscar', debounced],
    queryFn: () => api.get('/buscar', { params: { q: debounced } }).then((r) => r.data),
    enabled: debounced.length >= 2,
  });
  const grupos = data?.grupos || [];

  // Atajo Cmd/Ctrl+K (enfoca el buscador) y cierre con Escape
  useEffect(() => {
    const h = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setAbierto(true);
        if (window.matchMedia('(max-width: 639px)').matches) setMovil(true);
        setTimeout(() => inputRef.current?.focus(), 0);
      } else if (e.key === 'Escape') {
        setAbierto(false); setMovil(false); inputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  // Cerrar al hacer clic fuera de cualquier contenedor del buscador
  useEffect(() => {
    const h = (e) => { if (!e.target.closest('[data-busqueda]')) { setAbierto(false); setMovil(false); } };
    window.addEventListener('mousedown', h);
    return () => window.removeEventListener('mousedown', h);
  }, []);

  const ir = (url) => { navigate(url); setAbierto(false); setMovil(false); setQ(''); };
  const cambiar = (e) => { setQ(e.target.value); setAbierto(true); };

  const panel = abierto && q.trim().length >= 2 && (
    <div className="absolute left-0 right-0 mt-2 z-50 max-h-[70vh] overflow-y-auto rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white/95 dark:bg-neutral-950/95 backdrop-blur-xl shadow-xl py-2">
      {isFetching && grupos.length === 0 ? (
        <div className="flex items-center gap-2 px-4 py-6 text-sm text-neutral-500"><Spinner /> Buscando…</div>
      ) : grupos.length === 0 ? (
        <div className="flex flex-col items-center gap-2 px-4 py-8 text-sm text-neutral-500">
          <Lupa className="w-6 h-6 opacity-50" />
          Sin resultados para “{q.trim()}”
        </div>
      ) : (
        grupos.map((g) => {
          const mod = MODULOS[g.modulo] || MODULOS['/'];
          const grad = gradiente(mod);
          return (
            <div key={g.tipo} className="px-2 py-1">
              <div className="flex items-center gap-2 px-2 py-1 text-[10px] font-semibold uppercase tracking-widest text-neutral-500">
                <span className="grid place-items-center w-4 h-4 rounded-md text-white text-[9px]" style={{ backgroundImage: grad }}>{mod.icono}</span>
                {g.tipo}
              </div>
              {g.items.map((it) => (
                <button
                  key={`${it.tipo}-${it.id}`}
                  type="button"
                  onClick={() => ir(it.url)}
                  className="w-full flex items-center gap-3 px-2 py-2 rounded-xl text-left hover:bg-neutral-100 dark:hover:bg-neutral-900 transition"
                >
                  <span className="grid place-items-center w-7 h-7 rounded-xl text-white text-xs shrink-0" style={{ backgroundImage: grad }}>{mod.icono}</span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold truncate">{it.titulo}</span>
                    {it.subtitulo && <span className="block text-xs text-neutral-500 truncate">{it.subtitulo}</span>}
                  </span>
                </button>
              ))}
            </div>
          );
        })
      )}
    </div>
  );

  const inputBox = (anchoFijo) => (
    <div className={`flex items-center gap-2 rounded-full px-3.5 py-2 bg-white/60 dark:bg-neutral-900/50 backdrop-blur border border-neutral-200/70 dark:border-neutral-700/60 text-neutral-600 dark:text-neutral-300 transition-all ${anchoFijo ? 'w-[280px] focus-within:w-[380px]' : 'w-full'}`}>
      <Lupa className="w-4 h-4 shrink-0 text-neutral-500" />
      <input
        ref={inputRef}
        value={q}
        onChange={cambiar}
        onFocus={() => setAbierto(true)}
        placeholder="Buscar en todo el sistema..."
        className="flex-1 bg-transparent outline-none text-sm placeholder:text-neutral-400 min-w-0"
        aria-label="Buscar en todo el sistema"
      />
      {isFetching && debounced.length >= 2 && <Spinner />}
    </div>
  );

  return (
    <>
      {/* Desktop: input inline centrado */}
      <div data-busqueda className="relative hidden sm:block">
        {inputBox(true)}
        {panel}
      </div>

      {/* Móvil: botón de lupa que abre un overlay a pantalla completa */}
      <button
        type="button"
        data-busqueda
        className="sm:hidden grid place-items-center w-9 h-9 rounded-lg border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300"
        onClick={() => { setMovil(true); setAbierto(true); setTimeout(() => inputRef.current?.focus(), 0); }}
        aria-label="Buscar"
      >
        <Lupa />
      </button>
      {movil && (
        <div className="sm:hidden fixed inset-0 z-50 bg-black/40 backdrop-blur-sm" onClick={() => { setMovil(false); setAbierto(false); }}>
          <div data-busqueda className="relative m-3 mt-4" onClick={(e) => e.stopPropagation()}>
            {inputBox(false)}
            {panel}
          </div>
        </div>
      )}
    </>
  );
}
