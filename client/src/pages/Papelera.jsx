import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { GRAD_POR_MODELO, gradiente } from '../theme/modulos';
import { Titulo, Tabla, Fila, Celda, Badge, Cargando, Vacio, Confirmar } from '../components/ui/Basicos';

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
      <Link to="/configuracion" className="text-sm text-[color:var(--accent-from)] hover:underline">← Configuración</Link>
      <Titulo>Papelera</Titulo>

      <div className="flex flex-wrap items-center gap-2 mb-4">
        <input className="campo !w-auto flex-1 min-w-[200px]" placeholder="Buscar por nombre o tipo…" value={busca} onChange={(e) => setBusca(e.target.value)} />
      </div>
      <div className="flex flex-wrap gap-2 mb-4">
        {tipos.map((t) => (
          <button key={t} onClick={() => setTipoFiltro(t)}
            style={tipoFiltro === t ? { backgroundImage: 'var(--accent-grad)' } : undefined}
            className={`px-3.5 py-1.5 rounded-xl text-sm border transition ${tipoFiltro === t ? 'text-white border-transparent shadow-suave' : 'border-neutral-200 dark:border-neutral-700 hover:border-[color:var(--accent-from)]'}`}>
            {t === 'TODOS' ? 'Todos' : t}
          </button>
        ))}
      </div>

      {filtrados.length === 0 ? <Vacio>La papelera está vacía.</Vacio> : (
        <Tabla columnas={['', 'Elemento', 'Tipo', 'Eliminado por', 'Fecha de eliminación', '']}>
          {filtrados.map((it) => {
            const mod = GRAD_POR_MODELO[it.modelo] || { from: '#6b7280', to: '#374151', icono: '•' };
            return (
              <Fila key={`${it.modelo}-${it.id}`}>
                <Celda>
                  <span className="grid place-items-center w-8 h-8 rounded-xl text-white text-sm shadow-suave" style={{ backgroundImage: gradiente(mod) }}>{mod.icono}</span>
                </Celda>
                <Celda className="font-semibold">{it.nombre}</Celda>
                <Celda><Badge clase="bg-neutral-200 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">{it.tipo}</Badge></Celda>
                <Celda>{it.eliminadoPor || '—'}</Celda>
                <Celda className="whitespace-nowrap">{fechaHora(it.fechaEliminacion)}</Celda>
                <Celda>
                  <div className="flex gap-1 justify-end">
                    <button type="button" title="Restaurar"
                      className="px-2 py-1 rounded-lg text-neutral-400 hover:text-[color:var(--accent-from)] hover:bg-neutral-100 dark:hover:bg-neutral-900 transition"
                      onClick={() => restaurar.mutate(it)}>↩</button>
                    <button type="button" title="Eliminar definitivamente"
                      className="px-2 py-1 rounded-lg text-neutral-400 hover:text-red-500 hover:bg-neutral-100 dark:hover:bg-neutral-900 transition"
                      onClick={() => { setErrorEliminar(null); setEliminando(it); }}>🗑</button>
                  </div>
                </Celda>
              </Fila>
            );
          })}
        </Tabla>
      )}

      <p className="text-xs text-neutral-500 mt-4">Los elementos en la papelera se eliminan automáticamente después de 30 días.</p>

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
