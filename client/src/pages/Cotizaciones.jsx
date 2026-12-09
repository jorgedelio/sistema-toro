import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useEmpresa } from '../context/EmpresaContext';
import { dinero, fechaCorta, ESTADOS_COTIZACION } from '../utils/formato';
import { Plus } from 'lucide-react';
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
      <Titulo
        descripcion="Propuestas con precio IVA incluido, de borrador a aceptada."
        accion={puedeEditar && <button className="boton" onClick={() => navigate('/cotizaciones/nueva')}><Plus aria-hidden="true" /> Nueva cotización</button>}
      >
        Cotizaciones
      </Titulo>
      <SubNavCotizaciones />

      {cotizaciones.length === 0 ? <Vacio>Sin cotizaciones. Crea una o muévete por el pipeline.</Vacio> : (
        <Tabla columnas={['Número', 'Cliente', 'Plantilla', 'Total', 'Fecha', 'Estado', '']}>
          {cotizaciones.map((c) => (
            <Fila key={c.id} onClick={() => navigate(`/cotizaciones/${c.id}`)}>
              <Celda className="font-semibold whitespace-nowrap">{c.numero}</Celda>
              <Celda className="min-w-[180px]">
                {c.cliente.nombre}
                <div className="text-xs text-tg-muted mt-0.5">{c.empresa.nombre}</div>
              </Celda>
              <Celda className="capitalize">{c.plantilla}</Celda>
              <Celda className="font-semibold whitespace-nowrap">{dinero(c.total, c.moneda)}</Celda>
              <Celda className="whitespace-nowrap">{fechaCorta(c.fecha)}</Celda>
              <Celda><Badge tono={ESTADOS_COTIZACION[c.estado].tono}>{ESTADOS_COTIZACION[c.estado].nombre}</Badge></Celda>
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
