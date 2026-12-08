import { useState } from 'react';
import { useNavigate, NavLink } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Titulo, Tabla, Fila, Celda, Badge, Cargando, Vacio, BotonesFila, Confirmar } from '../components/ui/Basicos';

// Sub-navegación del módulo Cotizaciones (Cotizaciones / Plantillas)
export function SubNavCotizaciones() {
  const clase = ({ isActive }) =>
    `px-3.5 py-1.5 rounded-xl text-sm border transition ${
      isActive ? 'text-white border-transparent shadow-suave' : 'border-neutral-200 dark:border-neutral-700 hover:border-[color:var(--accent-from)]'
    }`;
  const estilo = ({ isActive }) => (isActive ? { backgroundImage: 'var(--accent-grad)' } : undefined);
  return (
    <div className="flex gap-2 mb-4">
      <NavLink to="/cotizaciones" end className={clase} style={estilo}>Cotizaciones</NavLink>
      <NavLink to="/plantillas" className={clase} style={estilo}>Plantillas</NavLink>
    </div>
  );
}

export default function Plantillas() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { puedeEditar } = useAuth();
  const [eliminando, setEliminando] = useState(null);
  const [errorEliminar, setErrorEliminar] = useState(null);

  const { data: plantillas, isLoading } = useQuery({
    queryKey: ['plantillas'],
    queryFn: () => api.get('/plantillas').then((r) => r.data),
  });

  const crear = useMutation({
    mutationFn: () => api.post('/plantillas', { nombre: 'Nueva plantilla' }),
    onSuccess: (res) => { qc.invalidateQueries({ queryKey: ['plantillas'] }); navigate(`/plantillas/${res.data.id}`); },
  });
  const duplicar = useMutation({
    mutationFn: (id) => api.post(`/plantillas/${id}/duplicar`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['plantillas'] }),
  });
  const borrar = useMutation({
    mutationFn: (id) => api.delete(`/plantillas/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['plantillas'] }); setEliminando(null); setErrorEliminar(null); },
    onError: (err) => setErrorEliminar(mensajeError(err)),
  });

  if (isLoading) return <Cargando />;

  return (
    <div>
      <Titulo accion={puedeEditar && <button className="boton" onClick={() => crear.mutate()} disabled={crear.isPending}>+ Nueva plantilla</button>}>
        Cotizaciones
      </Titulo>
      <SubNavCotizaciones />

      {plantillas.length === 0 ? <Vacio>Aún no hay plantillas. Crea una para generar PDF de cotizaciones con tu marca.</Vacio> : (
        <Tabla columnas={['Nombre', 'Empresa emisora', 'Colores', 'Predeterminada', '']}>
          {plantillas.map((p) => (
            <Fila key={p.id} onClick={() => navigate(`/plantillas/${p.id}`)}>
              <Celda className="font-semibold">{p.nombre}</Celda>
              <Celda>{p.empresaEmisora?.nombre || '—'}</Celda>
              <Celda>
                <span className="flex gap-1">
                  {[[p.colorPrimario, p.colorPrimario2], [p.colorAcento, p.colorAcento2], [p.colorSecundario, p.colorSecundario2]].map(([a, b], i) => (
                    <span key={i} className="w-6 h-5 rounded-md border border-black/10" style={{ backgroundImage: `linear-gradient(135deg, ${a}, ${b})` }} title={`${a} → ${b}`} />
                  ))}
                </span>
              </Celda>
              <Celda>{p.porDefecto && <Badge clase="bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300">Predeterminada</Badge>}</Celda>
              <Celda>
                {puedeEditar && (
                  <div className="flex gap-1 justify-end">
                    <button type="button" title="Duplicar"
                      className="px-2 py-1 rounded-lg text-neutral-400 hover:text-[color:var(--accent-from)] hover:bg-neutral-100 dark:hover:bg-neutral-900 transition"
                      onClick={(e) => { e.stopPropagation(); duplicar.mutate(p.id); }}>⧉</button>
                    <BotonesFila onEditar={() => navigate(`/plantillas/${p.id}`)} onEliminar={() => setEliminando(p)} />
                  </div>
                )}
              </Celda>
            </Fila>
          ))}
        </Tabla>
      )}

      <Confirmar
        abierto={!!eliminando}
        mensaje={eliminando ? `Se eliminará la plantilla "${eliminando.nombre}". Las cotizaciones que la usaban quedarán sin plantilla.` : ''}
        onCerrar={() => { setEliminando(null); setErrorEliminar(null); }}
        onConfirmar={() => borrar.mutate(eliminando.id)}
        pendiente={borrar.isPending}
        error={errorEliminar}
      />
    </div>
  );
}
