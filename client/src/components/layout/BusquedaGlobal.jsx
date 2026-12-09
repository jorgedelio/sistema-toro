import { useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search, X, ChevronRight } from 'lucide-react';
import { api } from '../../api/client';
import { MODULOS } from '../../theme/modulos';
import { Portal, enfocarItem } from '../ui/Capas';

function Spinner() {
  return <span className="w-4 h-4 rounded-full border-2 border-tg-line border-t-tg-accent animate-spin motion-reduce:animate-none shrink-0" aria-hidden="true" />;
}

const esMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

// Búsqueda global (Cmd/Ctrl+K). La píldora de la barra superior abre un diálogo de
// vidrio con el buscador; la consulta, el debounce y el endpoint (/buscar) son los
// mismos de antes. Esc o clic fuera cierran y el foco vuelve a la píldora.
// El diálogo va en <Portal>: dentro de la barra (backdrop-filter) quedaba encerrado
// en ella y el escenario lo tapaba. Flechas: ↓ desde el input entra a los resultados,
// ↑/↓ los recorren y ↑ en el primero vuelve al input.
export default function BusquedaGlobal() {
  const navigate = useNavigate();
  const [abierto, setAbierto] = useState(false);
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const inputRef = useRef(null);
  const disparador = useRef(null);
  const lista = useRef(null);
  const id = useId();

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

  const cerrar = () => { setAbierto(false); setQ(''); setTimeout(() => disparador.current?.focus(), 0); };

  // Atajo Cmd/Ctrl+K (abre/cierra) y Escape
  useEffect(() => {
    const h = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setAbierto((v) => !v);
      } else if (e.key === 'Escape' && abierto) {
        cerrar();
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [abierto]);

  useEffect(() => { if (abierto) setTimeout(() => inputRef.current?.focus(), 0); }, [abierto]);

  const ir = (url) => { navigate(url); setAbierto(false); setQ(''); };
  const hayConsulta = q.trim().length >= 2;

  const teclas = (e) => {
    if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return;
    const items = [...(lista.current?.querySelectorAll('button') || [])];
    const i = items.indexOf(document.activeElement);
    if (!items.length || (i < 0 && e.key === 'ArrowUp')) return;
    e.preventDefault();
    if (i < 0) return enfocarItem(lista.current);
    if (e.key === 'ArrowUp' && i === 0) return inputRef.current?.focus();
    items[Math.min(items.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))].focus();
  };

  return (
    <>
      <button type="button" ref={disparador} className="tg-ask" onClick={() => setAbierto(true)} aria-haspopup="dialog" aria-expanded={abierto} aria-controls={abierto ? id : undefined} aria-label="Buscar en todo el sistema">
        <Search aria-hidden="true" />
        <span>Buscar clientes, proyectos, facturas…</span>
        <kbd className="hidden sm:inline" aria-hidden="true">{esMac ? '⌘K' : 'Ctrl K'}</kbd>
      </button>

      {abierto && (
        <Portal>
        <div className="tg-capa flex items-start justify-center p-3 sm:p-6 sm:pt-[12vh]" onMouseDown={(e) => { if (e.target === e.currentTarget) cerrar(); }}>
          <div className="tg-dialogo w-full max-w-xl p-3" id={id} onKeyDown={teclas} role="dialog" aria-modal="true" aria-label="Buscar en todo el sistema">
            <div className="flex items-center gap-2 px-2">
              <Search className="w-5 h-5 shrink-0 text-tg-muted" aria-hidden="true" />
              <input
                ref={inputRef}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Buscar en todo el sistema…"
                className="flex-1 min-w-0 min-h-[48px] bg-transparent text-base outline-none placeholder:text-tg-muted"
                aria-label="Buscar en todo el sistema"
              />
              {isFetching && debounced.length >= 2 && <Spinner />}
              <button type="button" className="tg-icono-boton chico" onClick={cerrar} aria-label="Cerrar búsqueda"><X /></button>
            </div>

            <div ref={lista} className="mt-2 max-h-[60vh] overflow-y-auto border-t border-tg-line pt-2" aria-live="polite">
              {!hayConsulta ? (
                <p className="px-3 py-6 text-sm text-tg-muted">Escribe al menos 2 letras. Busca en clientes, proyectos, facturas, cotizaciones, oportunidades y pautas.</p>
              ) : isFetching && grupos.length === 0 ? (
                <div className="flex items-center gap-2 px-3 py-6 text-sm text-tg-muted"><Spinner /> Buscando…</div>
              ) : grupos.length === 0 ? (
                <p className="px-3 py-8 text-center text-sm text-tg-muted">Sin resultados para “{q.trim()}”</p>
              ) : (
                grupos.map((g) => {
                  const mod = MODULOS[g.modulo] || MODULOS['/'];
                  return (
                    <div key={g.tipo} className="py-1">
                      <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-tg-muted">{g.tipo}</div>
                      {g.items.map((it) => (
                        <button key={`${it.tipo}-${it.id}`} type="button" onClick={() => ir(it.url)} className="tg-menu-item">
                          <span className="tg-metrica-icono" aria-hidden="true"><mod.Icono /></span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold truncate">{it.titulo}</span>
                            {it.subtitulo && <span className="block text-xs text-tg-muted truncate">{it.subtitulo}</span>}
                          </span>
                          <ChevronRight className="w-4 h-4 text-tg-muted shrink-0" aria-hidden="true" />
                        </button>
                      ))}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
        </Portal>
      )}
    </>
  );
}
