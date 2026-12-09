import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Bell, TriangleAlert, Info, Check, Trash2, ArrowRight } from 'lucide-react';
import { api } from '../../api/client';

// Destino de navegación del enlace "Ver" según el tipo/entidad de la alerta
function destino(a) {
  if (a.proyectoId) return `/proyectos/${a.proyectoId}`;
  if (a.oportunidadId) return '/pipeline';
  if (a.tipo === 'facturas_vencidas') return '/facturas';
  if (a.tipo === 'caja_baja') return '/reportes';
  return null;
}

export default function Notificaciones() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [abierto, setAbierto] = useState(false);
  const ref = useRef(null);

  const { data: alertas = [] } = useQuery({
    queryKey: ['alertas'],
    queryFn: () => api.get('/alertas').then((r) => r.data),
    refetchInterval: 60000, // refresca el centro de notificaciones cada minuto
  });
  const noLeidas = alertas.filter((a) => !a.leida).length;

  const recargar = () => qc.invalidateQueries({ queryKey: ['alertas'] });
  const marcarLeida = useMutation({ mutationFn: (id) => api.patch(`/alertas/${id}/leer`), onSuccess: recargar });
  const eliminar = useMutation({ mutationFn: (id) => api.delete(`/alertas/${id}`), onSuccess: recargar });

  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (e) => { if (ref.current && !ref.current.contains(e.target)) setAbierto(false); };
    window.addEventListener('mousedown', fuera);
    return () => window.removeEventListener('mousedown', fuera);
  }, [abierto]);

  const irA = (a) => {
    const url = destino(a);
    if (!a.leida) marcarLeida.mutate(a.id);
    setAbierto(false);
    if (url) navigate(url);
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        className="tg-icono-boton"
        title="Notificaciones"
        aria-label={noLeidas > 0 ? `Notificaciones, ${noLeidas} sin leer` : 'Notificaciones'}
        aria-expanded={abierto}
      >
        <Bell aria-hidden="true" />
        {noLeidas > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[20px] h-5 px-1 grid place-items-center rounded-full bg-tg-accent text-white dark:text-tg-primary-ink text-[11px] font-semibold ring-2 ring-[color:var(--tg-surface)]" aria-hidden="true">
            {noLeidas > 9 ? '9+' : noLeidas}
          </span>
        )}
      </button>

      {abierto && (
        <div className="tg-menu absolute right-0 mt-2 w-[360px] max-w-[calc(100vw-1.5rem)] z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-tg-line">
            <span className="font-semibold text-sm">Notificaciones</span>
            <span className="text-xs text-tg-muted">{noLeidas} sin leer</span>
          </div>
          <div className="max-h-[60vh] overflow-y-auto p-1.5">
            {alertas.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-tg-muted">Sin alertas. Todo en orden.</div>
            ) : (
              alertas.map((a) => (
                <div key={a.id} className={`flex gap-3 px-3 py-3 rounded-2xl ${a.leida ? 'opacity-70' : 'bg-tg-inner'}`}>
                  <span
                    className={`mt-0.5 grid place-items-center w-8 h-8 rounded-xl shrink-0 ${a.nivel === 'critica' ? 'text-tg-danger bg-tg-danger/10' : 'text-tg-info bg-tg-info/10'}`}
                    title={a.nivel === 'critica' ? 'Crítica' : 'Aviso'}
                  >
                    {a.nivel === 'critica' ? <TriangleAlert className="w-4 h-4" aria-label="Crítica" /> : <Info className="w-4 h-4" aria-label="Aviso" />}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm leading-snug">{a.mensaje}</p>
                    <div className="flex flex-wrap items-center gap-1 mt-1.5 -ml-2 text-xs font-medium">
                      {destino(a) && (
                        <button type="button" className="inline-flex items-center gap-1 min-h-[32px] px-2 rounded-full text-tg-accent-text hover:bg-tg-raised" onClick={() => irA(a)}>
                          Ver <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                      {!a.leida && (
                        <button type="button" className="inline-flex items-center gap-1 min-h-[32px] px-2 rounded-full text-tg-muted hover:text-tg-success hover:bg-tg-raised" onClick={() => marcarLeida.mutate(a.id)} title="Marcar como leída">
                          <Check className="w-3.5 h-3.5" aria-hidden="true" /> Leída
                        </button>
                      )}
                      <button type="button" className="inline-flex items-center gap-1 min-h-[32px] px-2 rounded-full text-tg-muted hover:text-tg-danger hover:bg-tg-raised" onClick={() => eliminar.mutate(a.id)} title="Eliminar">
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" /> Eliminar
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
