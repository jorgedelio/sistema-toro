import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useEmpresa } from '../context/EmpresaContext';
import { dinero, fechaCorta, ESTADOS_COTIZACION } from '../utils/formato';
import { Titulo, Tabla, Fila, Celda, Badge, Cargando, Vacio, BotonesFila, Confirmar } from '../components/ui/Basicos';
import { SubNavCotizaciones } from './Plantillas';
import DuplicarCotizacionModal from '../components/DuplicarCotizacionModal';

export default function Cotizaciones() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { puedeEditar } = useAuth();
  const { filtro } = useEmpresa();
  const [eliminando, setEliminando] = useState(null);
  const [duplicando, setDuplicando] = useState(null);
  const [errorEliminar, setErrorEliminar] = useState(null);

  const { data: cotizaciones, isLoading } = useQuery({
    queryKey: ['cotizaciones', filtro],
    queryFn: () => api.get('/cotizaciones', { params: filtro }).then((r) => r.data),
  });

  const borrar = useMutation({
    mutationFn: (id) => api.delete(`/cotizaciones/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['cotizaciones'] }); setEliminando(null); setErrorEliminar(null); },
    onError: (err) => setErrorEliminar(mensajeError(err)),
  });

  if (isLoading) return <Cargando />;

  return (
    <div>
      <Titulo accion={puedeEditar && <button className="boton" onClick={() => navigate('/cotizaciones/nueva')}>+ Nueva cotización</button>}>
        Cotizaciones
      </Titulo>
      <SubNavCotizaciones />

      {cotizaciones.length === 0 ? <Vacio>Sin cotizaciones. Crea una o muévete por el pipeline.</Vacio> : (
        <Tabla columnas={['Número', 'Cliente', 'Empresa', 'Plantilla', 'Total', 'Fecha', 'Estado', '']}>
          {cotizaciones.map((c) => (
            <Fila key={c.id} onClick={() => navigate(`/cotizaciones/${c.id}`)}>
              <Celda className="font-semibold">{c.numero}</Celda>
              <Celda>{c.cliente.nombre}</Celda>
              <Celda>{c.empresa.nombre}</Celda>
              <Celda className="capitalize">{c.plantilla}</Celda>
              <Celda className="font-semibold">{dinero(c.total, c.moneda)}</Celda>
              <Celda>{fechaCorta(c.fecha)}</Celda>
              <Celda><Badge clase={ESTADOS_COTIZACION[c.estado].clase}>{ESTADOS_COTIZACION[c.estado].nombre}</Badge></Celda>
              <Celda>
                {puedeEditar && (
                  <BotonesFila
                    onDuplicar={() => setDuplicando(c)}
                    onEditar={() => navigate(`/cotizaciones/${c.id}`)}
                    onEliminar={() => setEliminando(c)}
                  />
                )}
              </Celda>
            </Fila>
          ))}
        </Tabla>
      )}

      {duplicando && <DuplicarCotizacionModal cotizacion={duplicando} onCerrar={() => setDuplicando(null)} />}

      <Confirmar
        abierto={!!eliminando}
        mensaje={eliminando ? `Se eliminará la cotización ${eliminando.numero} con todas sus líneas.` : ''}
        onCerrar={() => { setEliminando(null); setErrorEliminar(null); }}
        onConfirmar={() => borrar.mutate(eliminando.id)}
        pendiente={borrar.isPending}
        error={errorEliminar}
      />
    </div>
  );
}
