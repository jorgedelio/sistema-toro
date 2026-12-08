import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Titulo, Modal, Campo, Tabla, Fila, Celda, Badge, Cargando, ErrorAviso, BotonesFila, Confirmar } from '../components/ui/Basicos';

const VACIA = { nombre: '', monedaBase: 'GTQ', nit: '', regimenFiscal: '', direccion: '', notas: '' };

export default function Empresas() {
  const qc = useQueryClient();
  const { puedeEditar } = useAuth();
  const [editando, setEditando] = useState(null);
  const [eliminando, setEliminando] = useState(null);
  const [error, setError] = useState(null);
  const [errorEliminar, setErrorEliminar] = useState(null);

  const { data: empresas, isLoading } = useQuery({
    queryKey: ['empresas'],
    queryFn: () => api.get('/empresas').then((r) => r.data),
  });

  const guardar = useMutation({
    mutationFn: (e) => (e.id ? api.put(`/empresas/${e.id}`, e) : api.post('/empresas', e)),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['empresas'] }); setEditando(null); setError(null); },
    onError: (err) => setError(mensajeError(err)),
  });

  const borrar = useMutation({
    mutationFn: (id) => api.delete(`/empresas/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['empresas'] }); setEliminando(null); setErrorEliminar(null); },
    onError: (err) => setErrorEliminar(mensajeError(err)),
  });

  const cambiarActiva = useMutation({
    mutationFn: ({ id, activa }) => api.patch(`/empresas/${id}/activa`, { activa }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['empresas'] }),
  });

  if (isLoading) return <Cargando />;

  return (
    <div>
      <Titulo accion={puedeEditar && <button className="boton" onClick={() => setEditando(VACIA)}>+ Nueva empresa</button>}>
        Empresas
      </Titulo>

      <Tabla columnas={['Nombre', 'Moneda base', 'NIT', 'Régimen fiscal', 'Clientes', 'Proyectos', 'Estado', '']}>
        {empresas.map((e) => (
          <Fila key={e.id} onClick={puedeEditar ? () => setEditando(e) : undefined}>
            <Celda className="font-semibold">{e.nombre}</Celda>
            <Celda>{e.monedaBase}</Celda>
            <Celda>{e.nit || '—'}</Celda>
            <Celda>{e.regimenFiscal || '—'}</Celda>
            <Celda>{e._count.clientes}</Celda>
            <Celda>{e._count.proyectos}</Celda>
            <Celda>
              {puedeEditar ? (
                <button
                  type="button"
                  role="switch"
                  aria-checked={e.activa}
                  onClick={(ev) => { ev.stopPropagation(); cambiarActiva.mutate({ id: e.id, activa: !e.activa }); }}
                  className="flex items-center gap-2 text-sm select-none"
                  title={e.activa ? 'Marcar como no activa' : 'Marcar como activa'}
                >
                  <span className={`relative w-9 h-5 rounded-full transition ${e.activa ? '' : 'bg-neutral-300 dark:bg-neutral-700'}`} style={e.activa ? { backgroundImage: 'var(--accent-grad)' } : undefined}>
                    <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${e.activa ? 'translate-x-4' : ''}`} />
                  </span>
                  <span className={e.activa ? '' : 'text-neutral-500'}>{e.activa ? 'Activa' : 'No activa'}</span>
                </button>
              ) : (
                <Badge clase={e.activa ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300' : 'bg-neutral-200 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400'}>
                  {e.activa ? 'Activa' : 'Inactiva'}
                </Badge>
              )}
            </Celda>
            <Celda>
              {puedeEditar && <BotonesFila onEditar={() => setEditando(e)} onEliminar={() => setEliminando(e)} />}
            </Celda>
          </Fila>
        ))}
      </Tabla>

      <Modal abierto={!!editando} titulo={editando?.id ? 'Editar empresa' : 'Nueva empresa'} onCerrar={() => setEditando(null)}>
        {editando && (
          <form onSubmit={(e) => { e.preventDefault(); guardar.mutate(editando); }} className="space-y-3">
            <ErrorAviso error={error} />
            <Campo etiqueta="Nombre">
              <input className="campo" value={editando.nombre} onChange={(e) => setEditando({ ...editando, nombre: e.target.value })} required />
            </Campo>
            <div className="grid grid-cols-2 gap-3">
              <Campo etiqueta="Moneda base">
                <select className="campo" value={editando.monedaBase} onChange={(e) => setEditando({ ...editando, monedaBase: e.target.value })}>
                  <option value="GTQ">Quetzales (GTQ)</option>
                  <option value="USD">Dólares (USD)</option>
                </select>
              </Campo>
              <Campo etiqueta="NIT">
                <input className="campo" value={editando.nit || ''} onChange={(e) => setEditando({ ...editando, nit: e.target.value })} />
              </Campo>
            </div>
            <Campo etiqueta="Régimen fiscal">
              <input className="campo" value={editando.regimenFiscal || ''} onChange={(e) => setEditando({ ...editando, regimenFiscal: e.target.value })} placeholder="Opcional simplificado (ISR 5%)" />
            </Campo>
            <Campo etiqueta="Dirección fiscal">
              <input className="campo" value={editando.direccion || ''} onChange={(e) => setEditando({ ...editando, direccion: e.target.value })} />
            </Campo>
            <Campo etiqueta="Notas">
              <textarea className="campo" rows={2} value={editando.notas || ''} onChange={(e) => setEditando({ ...editando, notas: e.target.value })} />
            </Campo>
            {editando.id && (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={editando.activa} onChange={(e) => setEditando({ ...editando, activa: e.target.checked })} />
                Empresa activa
              </label>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="boton-secundario" onClick={() => setEditando(null)}>Cancelar</button>
              <button className="boton" disabled={guardar.isPending}>Guardar</button>
            </div>
          </form>
        )}
      </Modal>

      <Confirmar
        abierto={!!eliminando}
        mensaje={eliminando ? `Se eliminará la empresa "${eliminando.nombre}". Si tiene clientes o proyectos asociados, el sistema lo impedirá.` : ''}
        onCerrar={() => { setEliminando(null); setErrorEliminar(null); }}
        onConfirmar={() => borrar.mutate(eliminando.id)}
        pendiente={borrar.isPending}
        error={errorEliminar}
      />
    </div>
  );
}
