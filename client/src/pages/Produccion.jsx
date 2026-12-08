import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useEmpresa } from '../context/EmpresaContext';
import { fechaCorta, fechaInput, ETAPAS_PRODUCCION } from '../utils/formato';
import Tablero from '../components/kanban/Tablero';
import { Titulo, Modal, Campo, Tabla, Fila, Celda, Badge, Cargando, Vacio, ErrorAviso } from '../components/ui/Basicos';

const COLORES = {
  GRABACION: 'bg-neutral-600',
  EDICION_AUDIO: 'bg-sky-700',
  DISENO_PORTADA: 'bg-violet-700',
  EDICION_VIDEO: 'bg-amber-700',
  PUBLICACION: 'bg-green-700',
};
const COLUMNAS = ETAPAS_PRODUCCION.map((e) => ({ ...e, color: COLORES[e.id] }));

export default function Produccion() {
  const qc = useQueryClient();
  const { puedeEditar } = useAuth();
  const { filtro } = useEmpresa();
  const [vista, setVista] = useState('kanban');
  const [editando, setEditando] = useState(null);
  const [error, setError] = useState(null);

  const { data: unidades, isLoading } = useQuery({
    queryKey: ['unidades', filtro],
    queryFn: () => api.get('/produccion/unidades', { params: filtro }).then((r) => r.data),
  });
  const { data: proyectos = [] } = useQuery({
    queryKey: ['proyectos', {}],
    queryFn: () => api.get('/proyectos').then((r) => r.data),
  });
  const { data: colaboradores = [] } = useQuery({
    queryKey: ['colaboradores'],
    queryFn: () => api.get('/colaboradores').then((r) => r.data),
  });
  const { data: capacidad = [] } = useQuery({
    queryKey: ['capacidad'],
    queryFn: () => api.get('/produccion/capacidad').then((r) => r.data),
    enabled: vista === 'capacidad',
  });

  const recargar = () => {
    qc.invalidateQueries({ queryKey: ['unidades'] });
    qc.invalidateQueries({ queryKey: ['capacidad'] });
  };

  const mover = useMutation({
    mutationFn: ({ id, etapa, posicion }) => api.patch(`/produccion/unidades/${id}/mover`, { etapa, posicion }),
    onSuccess: recargar,
    onError: (err) => setError(mensajeError(err)),
  });
  const guardar = useMutation({
    mutationFn: (u) => (u.id ? api.put(`/produccion/unidades/${u.id}`, u) : api.post('/produccion/unidades', u)),
    onSuccess: () => { recargar(); setEditando(null); setError(null); },
    onError: (err) => setError(mensajeError(err)),
  });
  const borrar = useMutation({
    mutationFn: (id) => api.delete(`/produccion/unidades/${id}`),
    onSuccess: () => { recargar(); setEditando(null); },
  });
  const asignar = useMutation({
    mutationFn: ({ unidadId, colaboradorId }) => api.post(`/produccion/unidades/${unidadId}/asignar`, { colaboradorId }),
    onSuccess: (res) => {
      recargar();
      qc.invalidateQueries({ queryKey: ['costos'] });
      if (editando) setEditando({ ...editando, asignaciones: [...(editando.asignaciones || []), res.data] });
    },
    onError: (err) => setError(mensajeError(err)),
  });
  const desasignar = useMutation({
    mutationFn: (asignacionId) => api.delete(`/produccion/asignaciones/${asignacionId}`),
    onSuccess: (_, asignacionId) => {
      recargar();
      if (editando) setEditando({ ...editando, asignaciones: editando.asignaciones.filter((a) => a.id !== asignacionId) });
    },
  });

  if (isLoading) return <Cargando />;

  const entregas = [...unidades]
    .filter((u) => u.fechaEntrega && !u.completada)
    .sort((a, b) => new Date(a.fechaEntrega) - new Date(b.fechaEntrega));

  return (
    <div>
      <Titulo accion={puedeEditar && (
        <button className="boton" onClick={() => setEditando({ proyectoId: '', nombre: '', fechaEntrega: '', notas: '', asignaciones: [] })}>
          + Nueva unidad
        </button>
      )}>
        Producción
      </Titulo>
      <ErrorAviso error={error} />

      <div className="flex gap-2 mb-4">
        {[['kanban', 'Tablero'], ['entregas', 'Calendario de entregas'], ['capacidad', 'Capacidad operativa']].map(([v, nombre]) => (
          <button key={v} onClick={() => setVista(v)}
            className={`px-3 py-1.5 rounded-lg text-sm border transition ${vista === v ? 'bg-[image:var(--accent-grad)] text-white border-transparent shadow-suave' : 'border-neutral-300 dark:border-neutral-700 hover:border-[color:var(--accent-from)]'}`}>
            {nombre}
          </button>
        ))}
      </div>

      {vista === 'kanban' && (
        unidades.length === 0 ? <Vacio>Sin unidades de trabajo. Crea un proyecto con N episodios o agrega unidades manualmente.</Vacio> : (
          <Tablero
            columnas={COLUMNAS}
            items={unidades}
            columnaDe={(u) => u.etapa}
            alMover={(item, etapa, posicion) => mover.mutate({ id: item.id, etapa, posicion })}
            deshabilitado={!puedeEditar}
            renderTarjeta={(u) => (
              <div>
                <div className="flex items-start justify-between gap-1">
                  <span className="font-semibold text-sm">{u.nombre}{u.completada ? ' ✓' : ''}</span>
                  <button
                    className="text-neutral-400 hover:text-toro-naranja dark:hover:text-toro-naranja-claro text-xs"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => setEditando({ ...u, fechaEntrega: fechaInput(u.fechaEntrega) })}
                  >✎</button>
                </div>
                <div className="text-xs text-neutral-500 mt-0.5">{u.proyecto.nombre} · {u.proyecto.cliente.nombre}</div>
                {u.fechaEntrega && (
                  <div className={`text-[11px] mt-1 ${new Date(u.fechaEntrega) < new Date() && !u.completada ? 'text-red-500 font-semibold' : 'text-neutral-500'}`}>
                    Entrega: {fechaCorta(u.fechaEntrega)}
                  </div>
                )}
                {u.asignaciones.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {u.asignaciones.map((a) => (
                      <Badge key={a.id} clase="bg-neutral-200 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">{a.colaborador.nombre}</Badge>
                    ))}
                  </div>
                )}
              </div>
            )}
          />
        )
      )}

      {vista === 'entregas' && (
        entregas.length === 0 ? <Vacio>No hay entregas programadas.</Vacio> : (
          <Tabla columnas={['Entrega', 'Unidad', 'Proyecto', 'Cliente', 'Etapa', 'Colaboradores']}>
            {entregas.map((u) => (
              <Fila key={u.id}>
                <Celda className={new Date(u.fechaEntrega) < new Date() ? 'text-red-500 font-semibold' : ''}>{fechaCorta(u.fechaEntrega)}</Celda>
                <Celda className="font-semibold">{u.nombre}</Celda>
                <Celda><Link className="text-[color:var(--accent-from)] hover:underline" to={`/proyectos/${u.proyectoId}`}>{u.proyecto.nombre}</Link></Celda>
                <Celda>{u.proyecto.cliente.nombre}</Celda>
                <Celda>{ETAPAS_PRODUCCION.find((e) => e.id === u.etapa)?.nombre}</Celda>
                <Celda>{u.asignaciones.map((a) => a.colaborador.nombre).join(', ') || '—'}</Celda>
              </Fila>
            ))}
          </Tabla>
        )
      )}

      {vista === 'capacidad' && (
        capacidad.length === 0 ? <Vacio>Sin colaboradores activos.</Vacio> : (
          <div className="grid gap-3 lg:grid-cols-2">
            {capacidad.map((c) => (
              <div key={c.id} className="tarjeta">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <span className="font-semibold">{c.nombre}</span>
                    {c.rol && <span className="text-sm text-neutral-500"> · {c.rol}</span>}
                  </div>
                  <Badge clase={c.unidadesActivas > 4 ? 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300' : c.unidadesActivas > 0 ? 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300' : 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300'}>
                    {c.unidadesActivas} unidades activas
                  </Badge>
                </div>
                {c.detalle.length === 0 ? <p className="text-sm text-neutral-500">Disponible.</p> : (
                  <ul className="text-sm space-y-1">
                    {c.detalle.map((d, i) => (
                      <li key={i} className="text-neutral-600 dark:text-neutral-400">
                        {d.unidad} — {d.proyecto} ({d.cliente}) · {ETAPAS_PRODUCCION.find((e) => e.id === d.etapa)?.nombre}
                        {d.fechaEntrega && ` · ${fechaCorta(d.fechaEntrega)}`}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )
      )}

      {/* Modal unidad */}
      <Modal abierto={!!editando} titulo={editando?.id ? `Editar ${editando.nombre}` : 'Nueva unidad de trabajo'} onCerrar={() => setEditando(null)}>
        {editando && (
          <form onSubmit={(e) => { e.preventDefault(); guardar.mutate(editando); }} className="space-y-3">
            <ErrorAviso error={error} />
            {!editando.id && (
              <Campo etiqueta="Proyecto">
                <select className="campo" value={editando.proyectoId} onChange={(e) => setEditando({ ...editando, proyectoId: Number(e.target.value) })} required>
                  <option value="">— Elegir —</option>
                  {proyectos.filter((p) => p.estado === 'ACTIVO').map((p) => <option key={p.id} value={p.id}>{p.nombre} ({p.cliente.nombre})</option>)}
                </select>
              </Campo>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Campo etiqueta="Nombre">
                <input className="campo" value={editando.nombre} onChange={(e) => setEditando({ ...editando, nombre: e.target.value })} required />
              </Campo>
              <Campo etiqueta="Fecha de entrega">
                <input type="date" className="campo" value={editando.fechaEntrega || ''} onChange={(e) => setEditando({ ...editando, fechaEntrega: e.target.value })} />
              </Campo>
            </div>
            <Campo etiqueta="Notas">
              <textarea className="campo" rows={2} value={editando.notas || ''} onChange={(e) => setEditando({ ...editando, notas: e.target.value })} />
            </Campo>

            {editando.id && (
              <div className="border border-neutral-200 dark:border-neutral-800 rounded-lg p-3">
                <div className="text-sm font-semibold mb-2">Colaboradores asignados (genera costo directo)</div>
                {(editando.asignaciones || []).map((a) => (
                  <div key={a.id} className="flex items-center justify-between text-sm mb-1">
                    <span>{a.colaborador.nombre}</span>
                    <button type="button" className="text-red-500 text-xs hover:underline" onClick={() => desasignar.mutate(a.id)}>Quitar</button>
                  </div>
                ))}
                <select
                  className="campo !py-1.5 mt-1"
                  value=""
                  onChange={(e) => e.target.value && asignar.mutate({ unidadId: editando.id, colaboradorId: Number(e.target.value) })}
                >
                  <option value="">+ Asignar colaborador…</option>
                  {colaboradores
                    .filter((c) => c.activo && !(editando.asignaciones || []).some((a) => a.colaboradorId === c.id))
                    .map((c) => <option key={c.id} value={c.id}>{c.nombre} ({c.rol || 'sin rol'})</option>)}
                </select>
              </div>
            )}

            <div className="flex justify-between gap-2 pt-2">
              {editando.id ? <button type="button" className="text-red-500 text-sm hover:underline" onClick={() => borrar.mutate(editando.id)}>Eliminar</button> : <span />}
              <div className="flex gap-2">
                <button type="button" className="boton-secundario" onClick={() => setEditando(null)}>Cancelar</button>
                <button className="boton" disabled={guardar.isPending}>Guardar</button>
              </div>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
