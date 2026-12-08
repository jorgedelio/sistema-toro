import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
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
        onClick={() => setAbierto((v) => !v)}
        className="relative grid place-items-center w-9 h-9 rounded-lg border border-neutral-200 dark:border-neutral-700 hover:border-toro-naranja transition"
        title="Notificaciones"
        aria-label="Notificaciones"
      >
        <span className="text-lg leading-none">🔔</span>
        {noLeidas > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 grid place-items-center rounded-full bg-red-600 text-white text-[10px] font-bold">
            {noLeidas > 9 ? '9+' : noLeidas}
          </span>
        )}
      </button>

      {abierto && (
        <div className="absolute right-0 mt-2 w-[340px] max-w-[calc(100vw-2rem)] z-50 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-xl overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-neutral-200 dark:border-neutral-800">
            <span className="font-semibold text-sm">Notificaciones</span>
            <span className="text-xs text-neutral-500">{noLeidas} sin leer</span>
          </div>
          <div className="max-h-[60vh] overflow-y-auto">
            {alertas.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-neutral-500">Sin alertas. Todo en orden ✓</div>
            ) : (
              alertas.map((a) => (
                <div
                  key={a.id}
                  className={`flex gap-2 px-4 py-3 border-b border-neutral-100 dark:border-neutral-900 last:border-0 ${
                    a.leida ? 'opacity-60' : 'bg-toro-naranja/5'
                  }`}
                >
                  <span className="mt-0.5 shrink-0" title={a.nivel === 'critica' ? 'Crítica' : 'Aviso'}>
                    {a.nivel === 'critica' ? '⚠️' : 'ℹ️'}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm leading-snug">{a.mensaje}</p>
                    <div className="flex items-center gap-3 mt-1.5 text-xs">
                      {destino(a) && (
                        <button className="text-toro-naranja dark:text-toro-naranja-claro hover:underline" onClick={() => irA(a)}>Ver</button>
                      )}
                      {!a.leida && (
                        <button className="text-neutral-500 hover:text-green-600" onClick={() => marcarLeida.mutate(a.id)} title="Marcar como leída">✓ Leída</button>
                      )}
                      <button className="text-neutral-500 hover:text-red-500" onClick={() => eliminar.mutate(a.id)} title="Eliminar">🗑 Eliminar</button>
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
