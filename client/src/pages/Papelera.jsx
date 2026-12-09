import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { RotateCcw, Search, Trash2 } from 'lucide-react';
import { GRAD_POR_MODELO } from '../theme/modulos';
import { Titulo, Tabla, Fila, Celda, Badge, Cargando, Vacio, Confirmar, Volver, Segmentado } from '../components/ui/Basicos';

const fechaHora = (f) => (f ? new Date(f).toLocaleString('es-GT', { dateStyle: 'medium', timeStyle: 'short' }) : '—');

export default function Papelera() {
  const qc = useQueryClient();
  const [busca, setBusca] = useState('');
  const [tipoFiltro, setTipoFiltro] = useState('TODOS');
  const [eliminando, setEliminando] = useState(null);
  const [errorEliminar, setErrorEliminar] = useState(null);

  const { data: items = [], isLoading } = useQuery({
    queryKey: ['papelera'],
    queryFn: () => api.get('/papelera').then((r) => r.data),
  });

  const recargar = () => {
    qc.invalidateQueries({ queryKey: ['papelera'] });
    // refrescar las listas de los módulos al restaurar
    ['proyectos', 'clientes', 'empresas', 'cuotas', 'costos', 'colaboradores', 'cotizaciones', 'oportunidades'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  };

  const restaurar = useMutation({
    mutationFn: (it) => api.patch(`/papelera/${it.modelo}/${it.id}/restaurar`),
    onSuccess: recargar,
  });
  const borrar = useMutation({
    mutationFn: (it) => api.delete(`/papelera/${it.modelo}/${it.id}`),
    onSuccess: () => { recargar(); setEliminando(null); setErrorEliminar(null); },
    onError: (err) => setErrorEliminar(mensajeError(err)),
  });

  if (isLoading) return <Cargando />;

  const tipos = ['TODOS', ...[...new Set(items.map((i) => i.tipo))]];
  const filtrados = items.filter((i) =>
    (tipoFiltro === 'TODOS' || i.tipo === tipoFiltro) &&
    (!busca || `${i.nombre} ${i.tipo}`.toLowerCase().includes(busca.toLowerCase())));

  return (
    <div>
      <Volver to="/configuracion">Configuración</Volver>
      <Titulo descripcion="Elementos eliminados: restáuralos o bórralos definitivamente. Se vacía sola a los 30 días.">Papelera</Titulo>

      <div className="tg-filtros !items-center">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-tg-muted pointer-events-none" aria-hidden="true" />
          <input className="campo !pl-10" aria-label="Buscar en la papelera" placeholder="Buscar por nombre o tipo…" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        {tipos.length > 2 && (
          <Segmentado
            etiqueta="Tipo de elemento"
            valor={tipoFiltro}
            onCambiar={setTipoFiltro}
            opciones={tipos.map((t) => ({ valor: t, etiqueta: t === 'TODOS' ? 'Todos' : t }))}
          />
        )}
      </div>

      {filtrados.length === 0 ? <Vacio>{items.length ? 'Nada coincide con la búsqueda.' : 'La papelera está vacía.'}</Vacio> : (
        <Tabla columnas={['Elemento', 'Eliminado por', 'Fecha de eliminación', '']}>
          {filtrados.map((it) => {
            const mod = GRAD_POR_MODELO[it.modelo];
            return (
              <Fila key={`${it.modelo}-${it.id}`}>
                <Celda className="min-w-[220px]">
                  <span className="flex items-center gap-3">
                    {/* Ícono del módulo = orientación (color de módulo permitido solo en íconos) */}
                    <span className="grid place-items-center w-9 h-9 rounded-xl border border-tg-rim bg-tg-inner shrink-0" aria-hidden="true">
                      {mod?.Icono ? <mod.Icono size={17} style={{ color: mod.from }} /> : <Trash2 className="w-4 h-4 text-tg-muted" />}
                    </span>
                    <span className="min-w-0">
                      <span className="font-semibold block">{it.nombre}</span>
                      <Badge>{it.tipo}</Badge>
                    </span>
                  </span>
                </Celda>
                <Celda>{it.eliminadoPor || '—'}</Celda>
                <Celda className="whitespace-nowrap">{fechaHora(it.fechaEliminacion)}</Celda>
                <Celda>
                  <div className="flex gap-1 justify-end whitespace-nowrap">
                    <button type="button" className="tg-boton-texto chico" onClick={() => restaurar.mutate(it)} disabled={restaurar.isPending}>
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" /> Restaurar
                    </button>
                    <button type="button" title="Eliminar definitivamente" aria-label={`Eliminar definitivamente ${it.nombre}`}
                      className="tg-icono-boton chico hover:!text-tg-danger"
                      onClick={() => { setErrorEliminar(null); setEliminando(it); }}><Trash2 /></button>
                  </div>
                </Celda>
              </Fila>
            );
          })}
        </Tabla>
      )}

      <Confirmar
        abierto={!!eliminando}
        mensaje={eliminando ? `Se eliminará definitivamente "${eliminando.nombre}" (${eliminando.tipo}). Esta acción es irreversible.` : ''}
        onCerrar={() => { setEliminando(null); setErrorEliminar(null); }}
        onConfirmar={() => borrar.mutate(eliminando)}
        pendiente={borrar.isPending}
        error={errorEliminar}
      />
    </div>
  );
}
