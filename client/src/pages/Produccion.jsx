import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { fechaCorta, fechaInput, ETAPAS_PRODUCCION } from '../utils/formato';
import Tablero from '../components/kanban/Tablero';
import { CheckCircle2, Pencil, Plus, Trash2, X } from 'lucide-react';
import { Titulo, Modal, Campo, Tabla, Fila, Celda, Badge, Cargando, Vacio, ErrorAviso, Segmentado, Panel } from '../components/ui/Basicos';
import { useClientesEnPausa, BadgePausa } from '../components/cobro/PagosClientes';

// Tono del punto de cada carril: avanza de neutro a publicado (éxito)
const TONOS = {
  GRABACION: undefined,
  EDICION_AUDIO: 'info',
  DISENO_PORTADA: 'accent',
  EDICION_VIDEO: 'warning',
  PUBLICACION: 'success',
};
const COLUMNAS = ETAPAS_PRODUCCION.map((e) => ({ ...e, tono: TONOS[e.id] }));
// Carga de trabajo por colaborador → tono del badge
const tonoCarga = (n) => (n > 4 ? 'danger' : n > 0 ? 'warning' : 'success');

export default function Produccion() {
  const qc = useQueryClient();
  const { puedeEditar } = useAuth();
  const pausados = useClientesEnPausa();
  const [vista, setVista] = useState('kanban');
  const [editando, setEditando] = useState(null);
  const [error, setError] = useState(null);

  const { data: unidades, isLoading } = useQuery({
    queryKey: ['unidades'],
    queryFn: () => api.get('/produccion/unidades').then((r) => r.data),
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
      <Titulo
        descripcion="Unidades de trabajo de cada proyecto, de la grabación a la publicación."
        accion={puedeEditar && (
          <button className="boton" onClick={() => setEditando({ proyectoId: '', nombre: '', fechaEntrega: '', notas: '', asignaciones: [] })}>
            <Plus aria-hidden="true" /> Nueva unidad
          </button>
        )}
      >
        Producción
      </Titulo>
      <ErrorAviso error={error} />

      <div className="mb-4">
        <Segmentado
          etiqueta="Vista de producción"
          valor={vista}
          onCambiar={setVista}
          opciones={[
            { valor: 'kanban', etiqueta: 'Tablero' },
            { valor: 'entregas', etiqueta: 'Calendario de entregas' },
            { valor: 'capacidad', etiqueta: 'Capacidad operativa' },
          ]}
        />
      </div>

      {vista === 'kanban' && (
        unidades.length === 0 ? <Vacio>Sin unidades de trabajo. Crea un proyecto con N episodios o agrega unidades manualmente.</Vacio> : (
          <Tablero
            columnas={COLUMNAS}
            items={unidades}
            columnaDe={(u) => u.etapa}
            alMover={(item, etapa, posicion) => mover.mutate({ id: item.id, etapa, posicion })}
            deshabilitado={!puedeEditar}
            renderTarjeta={(u) => {
              const atrasada = u.fechaEntrega && new Date(u.fechaEntrega) < new Date() && !u.completada;
              return (
                <div>
                  <div className="flex items-start justify-between gap-1">
                    <span className="font-semibold text-sm pt-1 inline-flex items-center gap-1.5">
                      {u.nombre}
                      {u.completada && <CheckCircle2 className="w-4 h-4 text-tg-success" aria-label="Completada" />}
                    </span>
                    {puedeEditar && (
                      <button
                        type="button"
                        title="Editar"
                        aria-label={`Editar ${u.nombre}`}
                        className="tg-icono-boton chico tg-revelar -mr-1.5 -mt-1"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() => setEditando({ ...u, fechaEntrega: fechaInput(u.fechaEntrega) })}
                      ><Pencil /></button>
                    )}
                  </div>
                  <div className="text-xs text-tg-muted mt-0.5">{u.proyecto.nombre} · {u.proyecto.cliente.nombre}</div>
                  {/* «Pausar» solo acá: Tablero.jsx lo comparten Ventas y Contactos, que no cambian */}
                  {pausados.has(u.proyecto.clienteId) && <div className="mt-1"><BadgePausa info={pausados.get(u.proyecto.clienteId)} /></div>}
                  {u.fechaEntrega && (
                    <div className={`text-[11px] mt-1 ${atrasada ? 'text-tg-danger font-semibold' : 'text-tg-muted'}`}>
                      Entrega: {fechaCorta(u.fechaEntrega)}{atrasada ? ' · atrasada' : ''}
                    </div>
                  )}
                  {u.asignaciones.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {u.asignaciones.map((a) => <Badge key={a.id}>{a.colaborador.nombre}</Badge>)}
                    </div>
                  )}
                </div>
              );
            }}
          />
        )
      )}

      {vista === 'entregas' && (
        entregas.length === 0 ? <Vacio>No hay entregas programadas.</Vacio> : (
          <Tabla columnas={['Entrega', 'Unidad', 'Proyecto', 'Etapa', 'Colaboradores']}>
            {entregas.map((u) => {
              const atrasada = new Date(u.fechaEntrega) < new Date();
              return (
                <Fila key={u.id}>
                  <Celda className={`whitespace-nowrap ${atrasada ? 'text-tg-danger font-semibold' : ''}`}>
                    {fechaCorta(u.fechaEntrega)}
                    {atrasada && <div className="text-xs font-medium">Atrasada</div>}
                  </Celda>
                  <Celda className="font-semibold">{u.nombre}</Celda>
                  <Celda>
                    <Link className="tg-enlace" to={`/proyectos/${u.proyectoId}`}>{u.proyecto.nombre}</Link>
                    <div className="text-xs text-tg-muted mt-0.5">{u.proyecto.cliente.nombre}</div>
                  </Celda>
                  <Celda>{ETAPAS_PRODUCCION.find((e) => e.id === u.etapa)?.nombre}</Celda>
                  <Celda>{u.asignaciones.map((a) => a.colaborador.nombre).join(', ') || '—'}</Celda>
                </Fila>
              );
            })}
          </Tabla>
        )
      )}

      {vista === 'capacidad' && (
        capacidad.length === 0 ? <Vacio>Sin colaboradores activos.</Vacio> : (
          <div className="grid gap-3 lg:grid-cols-2">
            {capacidad.map((c, i) => (
              <Panel
                key={c.id}
                titulo={c.nombre}
                subtitulo={c.rol || undefined}
                className="tg-entra"
                style={{ '--i': i }}
                accion={<Badge tono={tonoCarga(c.unidadesActivas)}>{c.unidadesActivas} {c.unidadesActivas === 1 ? 'unidad activa' : 'unidades activas'}</Badge>}
              >
                {c.detalle.length === 0 ? <p className="text-sm text-tg-muted">Disponible.</p> : (
                  <ul className="text-sm divide-y divide-tg-line">
                    {c.detalle.map((d, j) => (
                      <li key={j} className="py-2 first:pt-0 last:pb-0">
                        <div className="font-medium">{d.unidad}</div>
                        <div className="text-xs text-tg-muted mt-0.5">
                          {d.proyecto} ({d.cliente}) · {ETAPAS_PRODUCCION.find((e) => e.id === d.etapa)?.nombre}
                          {d.fechaEntrega && ` · ${fechaCorta(d.fechaEntrega)}`}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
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
              <div className="tg-hundida p-3">
                <div className="text-sm font-semibold">Colaboradores asignados</div>
                <p className="text-xs text-tg-muted mb-2">Cada asignación genera un costo directo.</p>
                {(editando.asignaciones || []).map((a) => (
                  <div key={a.id} className="flex items-center justify-between text-sm">
                    <span>{a.colaborador.nombre}</span>
                    <button type="button" className="tg-icono-boton chico hover:!text-tg-danger" title="Quitar" aria-label={`Quitar a ${a.colaborador.nombre}`} onClick={() => desasignar.mutate(a.id)}><X /></button>
                  </div>
                ))}
                <select
                  aria-label="Asignar colaborador"
                  className="campo mt-2"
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
              {editando.id ? <button type="button" className="tg-boton-texto" data-tono="danger" onClick={() => borrar.mutate(editando.id)}><Trash2 className="w-4 h-4" aria-hidden="true" /> Eliminar</button> : <span />}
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
