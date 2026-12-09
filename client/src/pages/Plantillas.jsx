import { useState } from 'react';
import { useNavigate, NavLink } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Plus } from 'lucide-react';
import { Titulo, Tabla, Fila, Celda, Badge, Cargando, Vacio, BotonesFila, Confirmar } from '../components/ui/Basicos';

// Sub-navegación del módulo Cotizaciones (Cotizaciones / Plantillas)
export function SubNavCotizaciones() {
  return (
    <nav className="tg-segmento mb-4" aria-label="Secciones de cotizaciones">
      <NavLink to="/cotizaciones" end>Cotizaciones</NavLink>
      <NavLink to="/plantillas">Plantillas</NavLink>
    </nav>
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
      <Titulo
        descripcion="Diseño del PDF de cotización: empresa emisora, colores y textos."
        accion={puedeEditar && <button className="boton" onClick={() => crear.mutate()} disabled={crear.isPending}><Plus aria-hidden="true" /> Nueva plantilla</button>}
      >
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
                    <span key={i} className="w-6 h-5 rounded-md border border-tg-line" style={{ backgroundImage: `linear-gradient(135deg, ${a}, ${b})` }} title={`${a} → ${b}`} />
                  ))}
                </span>
              </Celda>
              <Celda>{p.porDefecto && <Badge tono="success">Predeterminada</Badge>}</Celda>
              <Celda>
                {puedeEditar && (
                  <BotonesFila onDuplicar={() => duplicar.mutate(p.id)} onEditar={() => navigate(`/plantillas/${p.id}`)} onEliminar={() => setEliminando(p)} />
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
