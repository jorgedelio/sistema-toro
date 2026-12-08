import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Titulo, Modal, Campo, Tabla, Fila, Celda, Badge, Cargando, Vacio, ErrorAviso, BotonesFila, Confirmar } from '../components/ui/Basicos';

const TIPO_PERSONA = { COLABORADOR: 'Colaborador', PROVEEDOR: 'Proveedor' };
const NUEVA = { nombre: '', tipo: 'COLABORADOR', rol: '', email: '', telefono: '' };

export default function Colaboradores() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { puedeEditar } = useAuth();
  const [editando, setEditando] = useState(null);
  const [eliminando, setEliminando] = useState(null);
  const [error, setError] = useState(null);
  const [errorEliminar, setErrorEliminar] = useState(null);

  const { data: personas, isLoading } = useQuery({
    queryKey: ['colaboradores'],
    queryFn: () => api.get('/colaboradores').then((r) => r.data),
  });

  const guardar = useMutation({
    mutationFn: (c) => (c.id ? api.put(`/colaboradores/${c.id}`, c) : api.post('/colaboradores', c)),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['colaboradores'] }); setEditando(null); setError(null); },
    onError: (err) => setError(mensajeError(err)),
  });

  const borrar = useMutation({
    mutationFn: (id) => api.delete(`/colaboradores/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['colaboradores'] }); setEliminando(null); setErrorEliminar(null); },
    onError: (err) => setErrorEliminar(mensajeError(err)),
  });

  if (isLoading) return <Cargando />;

  return (
    <div>
      <Titulo accion={puedeEditar && (
        <button className="boton" onClick={() => { setError(null); setEditando({ ...NUEVA }); }}>+ Nueva persona</button>
      )}>
        Equipo
      </Titulo>

      {personas.length === 0 ? <Vacio>Sin personas registradas.</Vacio> : (
        <Tabla columnas={['Nombre', 'Tipo', 'Correo', 'Teléfono', 'Costos', 'Estado', '']}>
          {personas.map((c) => (
            <Fila key={c.id} onClick={() => navigate(`/colaboradores/${c.id}`)}>
              <Celda className="font-semibold">{c.nombre}</Celda>
              <Celda><Badge clase="bg-pink-100 text-pink-700 dark:bg-pink-900/40 dark:text-pink-300">{TIPO_PERSONA[c.tipo] || 'Colaborador'}</Badge></Celda>
              <Celda>{c.email || '—'}</Celda>
              <Celda>{c.telefono || '—'}</Celda>
              <Celda>{c._count.costos}</Celda>
              <Celda>
                <Badge clase={c.activo ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300' : 'bg-neutral-200 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400'}>
                  {c.activo ? 'Activo' : 'No activo'}
                </Badge>
              </Celda>
              <Celda>
                {puedeEditar && <BotonesFila onEditar={() => { setError(null); setEditando(c); }} onEliminar={() => setEliminando(c)} />}
              </Celda>
            </Fila>
          ))}
        </Tabla>
      )}

      <Modal abierto={!!editando} titulo={editando?.id ? 'Editar persona' : 'Nueva persona'} onCerrar={() => setEditando(null)}>
        {editando && (
          <form onSubmit={(e) => { e.preventDefault(); guardar.mutate(editando); }} className="space-y-3">
            <ErrorAviso error={error} />
            <div className="grid grid-cols-2 gap-3">
              <Campo etiqueta="Nombre">
                <input className="campo" value={editando.nombre} onChange={(e) => setEditando({ ...editando, nombre: e.target.value })} required />
              </Campo>
              <Campo etiqueta="Tipo">
                <select className="campo" value={editando.tipo || 'COLABORADOR'} onChange={(e) => setEditando({ ...editando, tipo: e.target.value })}>
                  <option value="COLABORADOR">Colaborador</option>
                  <option value="PROVEEDOR">Proveedor</option>
                </select>
              </Campo>
              <Campo etiqueta="Rol / especialidad">
                <input className="campo" value={editando.rol || ''} onChange={(e) => setEditando({ ...editando, rol: e.target.value })} placeholder="Editor de audio" />
              </Campo>
              <Campo etiqueta="Correo">
                <input type="email" className="campo" value={editando.email || ''} onChange={(e) => setEditando({ ...editando, email: e.target.value })} />
              </Campo>
              <Campo etiqueta="Teléfono">
                <input className="campo" value={editando.telefono || ''} onChange={(e) => setEditando({ ...editando, telefono: e.target.value })} />
              </Campo>
            </div>
            {editando.id && (
              <button
                type="button"
                role="switch"
                aria-checked={editando.activo}
                onClick={() => setEditando({ ...editando, activo: !editando.activo })}
                className="flex items-center gap-2 text-sm select-none"
              >
                <span className={`relative w-9 h-5 rounded-full transition ${editando.activo ? '' : 'bg-neutral-300 dark:bg-neutral-700'}`} style={editando.activo ? { backgroundImage: 'var(--accent-grad)' } : undefined}>
                  <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${editando.activo ? 'translate-x-4' : ''}`} />
                </span>
                {editando.activo ? 'Activo' : 'No activo'}
              </button>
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
        mensaje={eliminando ? `Se eliminará a "${eliminando.nombre}". Si tiene asignaciones o costos vinculados, el sistema lo impedirá.` : ''}
        onCerrar={() => { setEliminando(null); setErrorEliminar(null); }}
        onConfirmar={() => borrar.mutate(eliminando.id)}
        pendiente={borrar.isPending}
        error={errorEliminar}
      />
    </div>
  );
}
