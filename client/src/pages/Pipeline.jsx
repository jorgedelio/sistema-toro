import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { LayoutList, Kanban as LayoutKanban } from 'lucide-react';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useEmpresa } from '../context/EmpresaContext';
import { usePersistedState } from '../hooks/usePersistedState';
import { dinero, fechaCorta, fechaInput, ETAPAS_VENTA } from '../utils/formato';
import Tablero from '../components/kanban/Tablero';
import { Titulo, Modal, Campo, Tabla, Fila, Celda, Badge, BotonesFila, Cargando, ErrorAviso, Confirmar } from '../components/ui/Basicos';
import PanelOportunidad from '../components/PanelOportunidad';
import ClienteAutocomplete from '../components/ClienteAutocomplete';
import { IconoNota } from '../components/PanelNotas';

const COLORES = {
  CONTACTO_ESTABLECIDO: 'bg-neutral-600',
  REUNION_AGENDADA: 'bg-sky-700',
  HACIENDO_COTIZACION: 'bg-indigo-700',
  COTIZACION_ENVIADA: 'bg-violet-700',
  NEGOCIO_COMENZADO: 'bg-amber-700',
  CIERRE_GANADO: 'bg-green-700',
  CIERRE_PERDIDO: 'bg-red-800',
};

const COLUMNAS = ETAPAS_VENTA.map((e) => ({ ...e, color: COLORES[e.id] }));
const ETAPA_NOMBRE = Object.fromEntries(ETAPAS_VENTA.map((e) => [e.id, e.nombre]));
const aGTQ = (o) => Number(o.valorEstimado || 0) * (o.moneda === 'USD' ? 7.8 : 1);

export default function Pipeline() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { puedeEditar } = useAuth();
  const { filtro, empresas, empresaId } = useEmpresa();
  const [vista, setVista] = usePersistedState('ventas.vista', 'panel'); // 'tabla' | 'panel'
  const [search, setSearch] = usePersistedState('ventas.search', '');
  const [etapaF, setEtapaF] = usePersistedState('ventas.etapa', '');
  const [empresaF, setEmpresaF] = usePersistedState('ventas.empresa', '');
  const [pageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [editando, setEditando] = useState(null);
  const [panelId, setPanelId] = useState(null); // oportunidad abierta en el panel lateral
  const [pidiendoMotivo, setPidiendoMotivo] = useState(null); // { item, posicion }
  const [eliminando, setEliminando] = useState(null);
  const [aviso, setAviso] = useState(null); // resultado de automatización
  const [error, setError] = useState(null);

  useEffect(() => { setPage(1); }, [search, etapaF, empresaF]);

  const { data: oportunidades, isLoading } = useQuery({
    queryKey: ['oportunidades', filtro],
    queryFn: () => api.get('/oportunidades', { params: filtro }).then((r) => r.data),
  });
  const { data: clientes = [] } = useQuery({
    queryKey: ['clientes', {}],
    queryFn: () => api.get('/clientes').then((r) => r.data),
  });

  const recargar = () => qc.invalidateQueries({ queryKey: ['oportunidades'] });

  const mover = useMutation({
    mutationFn: ({ id, etapa, posicion, motivoPerdida }) =>
      api.patch(`/oportunidades/${id}/mover`, { etapa, posicion, motivoPerdida }).then((r) => r.data),
    onSuccess: (data) => {
      recargar();
      qc.invalidateQueries({ queryKey: ['proyectos'] });
      if (data.proyectoCreado) {
        setAviso({
          titulo: '🎉 Negocio ganado',
          mensaje: `Se generó automáticamente el proyecto con su plan de pagos.`,
          enlace: `/proyectos/${data.proyectoCreado.id}`,
          textoEnlace: 'Ver proyecto generado →',
        });
      } else if (data.ofrecerCotizacion) {
        setAviso({
          titulo: 'Crear cotización',
          mensaje: `¿Quieres crear ahora la cotización para "${data.oportunidad.nombre}"?`,
          accion: () => navigate(`/cotizaciones/nueva?oportunidadId=${data.oportunidad.id}`),
          textoAccion: 'Crear cotización',
        });
      }
    },
    onError: (err) => setError(mensajeError(err)),
  });

  const guardar = useMutation({
    mutationFn: (o) => (o.id ? api.put(`/oportunidades/${o.id}`, o) : api.post('/oportunidades', o)),
    onSuccess: () => { recargar(); setEditando(null); setError(null); },
    onError: (err) => setError(mensajeError(err)),
  });
  const borrar = useMutation({
    mutationFn: (id) => api.delete(`/oportunidades/${id}`),
    onSuccess: () => { recargar(); setEditando(null); setEliminando(null); },
    onError: (err) => setError(mensajeError(err)),
  });

  if (isLoading) return <Cargando />;

  const alMover = (item, etapa, posicion) => {
    if (etapa === 'CIERRE_PERDIDO') {
      setPidiendoMotivo({ item, posicion, motivo: '' });
      return;
    }
    mover.mutate({ id: item.id, etapa, posicion });
  };

  const nuevaVacia = () => setEditando({
    nombre: '', empresaId: empresaId || empresas[0]?.id, clienteId: '', tipo: 'PROYECTO',
    valorEstimado: '', moneda: 'GTQ', probabilidad: 50, fechaCierreEstimada: '', notas: '',
  });

  const clientesDeEmpresa = clientes.filter((c) => c.empresaId === Number(editando?.empresaId));
  const totalAbierto = oportunidades
    .filter((o) => !['CIERRE_GANADO', 'CIERRE_PERDIDO'].includes(o.etapa))
    .reduce((s, o) => s + Number(o.valorEstimado) * (o.moneda === 'USD' ? 7.8 : 1), 0);

  // Filtros (mismos que Contactos): texto (nombre/cliente), etapa y empresa.
  const t = search.trim().toLowerCase();
  const filtradas = oportunidades.filter((o) =>
    (!t || o.nombre.toLowerCase().includes(t) || o.cliente.nombre.toLowerCase().includes(t)) &&
    (!etapaF || o.etapa === etapaF) &&
    (!empresaF || o.empresa.id === Number(empresaF)));

  // Paginación de la vista de tabla (10 por página)
  const totalPaginas = Math.max(1, Math.ceil(filtradas.length / pageSize));
  const paginaActual = Math.min(page, totalPaginas);
  const desde = filtradas.length ? (paginaActual - 1) * pageSize + 1 : 0;
  const hasta = Math.min(paginaActual * pageSize, filtradas.length);
  const filtradasPagina = filtradas.slice((paginaActual - 1) * pageSize, paginaActual * pageSize);

  return (
    <div className="h-full flex flex-col">
      <Titulo accion={puedeEditar && <button className="boton" onClick={nuevaVacia}>+ Nueva oportunidad</button>}>
        Ventas
      </Titulo>
      <ErrorAviso error={error} />

      {/* Filtros + toggle de vista */}
      <div className="flex flex-wrap items-end gap-3 mb-4">
        <div className="w-full sm:flex-1 sm:min-w-[200px]">
          <label className="etiqueta">Buscar</label>
          <input className="campo" placeholder="Oportunidad o cliente…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="flex-1 sm:flex-none min-w-0">
          <label className="etiqueta">Etapa</label>
          <select className="campo w-full sm:!w-auto text-sm" value={etapaF} onChange={(e) => setEtapaF(e.target.value)}>
            <option value="">Todas</option>
            {ETAPAS_VENTA.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
          </select>
        </div>
        <div className="flex-1 sm:flex-none min-w-0">
          <label className="etiqueta">Empresa</label>
          <select className="campo w-full sm:!w-auto text-sm" value={empresaF} onChange={(e) => setEmpresaF(e.target.value)}>
            <option value="">Todas</option>
            {empresas.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
          </select>
        </div>
        <div className="ml-auto flex items-center rounded-lg border border-neutral-200 dark:border-neutral-800 overflow-hidden shrink-0">
          <button
            className={`grid place-items-center w-9 h-9 transition ${vista === 'tabla' ? 'bg-toro-naranja text-white' : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'}`}
            title="Vista de tabla" aria-label="Vista de tabla" onClick={() => setVista('tabla')}
          ><LayoutList size={18} /></button>
          <button
            className={`grid place-items-center w-9 h-9 transition ${vista === 'panel' ? 'bg-toro-naranja text-white' : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'}`}
            title="Vista de panel" aria-label="Vista de panel" onClick={() => setVista('panel')}
          ><LayoutKanban size={18} /></button>
        </div>
      </div>

      <p className="text-sm text-neutral-500 mb-4">
        Valor abierto estimado: <span className="font-semibold text-[color:var(--accent-from)]">{dinero(totalAbierto)}</span>
        {vista === 'panel' && ' · arrastra las tarjetas entre columnas'}
      </p>

      {vista === 'tabla' ? (
        <div className="flex-1 overflow-y-auto">
          <Tabla columnas={['Oportunidad', 'Cliente', 'Empresa', 'Etapa', 'Valor estimado', 'Probabilidad', 'Cierre estimado', '']}>
            {filtradasPagina.map((o) => (
              <Fila key={o.id} onClick={() => setPanelId(o.id)}>
                <Celda className="font-semibold">{o.nombre}</Celda>
                <Celda>{o.cliente.nombre}</Celda>
                <Celda>{o.empresa.nombre}</Celda>
                <Celda><span className={`text-xs font-semibold px-2 py-0.5 rounded-full text-white ${COLORES[o.etapa] || 'bg-neutral-600'}`}>{ETAPA_NOMBRE[o.etapa] || o.etapa}</span></Celda>
                <Celda className="font-semibold">{dinero(aGTQ(o))}</Celda>
                <Celda>{o.probabilidad}%</Celda>
                <Celda>{o.fechaCierreEstimada ? fechaCorta(o.fechaCierreEstimada) : '—'}</Celda>
                <Celda>{puedeEditar && <BotonesFila onEditar={() => setPanelId(o.id)} />}</Celda>
              </Fila>
            ))}
          </Tabla>
          {filtradas.length === 0 && <p className="text-sm text-neutral-500 mt-3">No hay oportunidades con estos filtros.</p>}
          {/* Paginación */}
          <div className="flex flex-wrap items-center justify-between gap-3 mt-3 text-sm">
            <span className="text-neutral-500">Mostrando {desde}–{hasta} de {filtradas.length}</span>
            <div className="flex items-center gap-1">
              <button className="boton-secundario !py-1 text-sm" disabled={paginaActual <= 1} onClick={() => setPage(paginaActual - 1)}>Anterior</button>
              {Array.from({ length: totalPaginas }, (_, i) => i + 1).map((n) => (
                <button key={n} onClick={() => setPage(n)}
                  className={`grid place-items-center min-w-8 h-8 px-2 rounded-lg text-sm transition ${n === paginaActual ? 'bg-toro-naranja text-white' : 'text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800'}`}>{n}</button>
              ))}
              <button className="boton-secundario !py-1 text-sm" disabled={paginaActual >= totalPaginas} onClick={() => setPage(paginaActual + 1)}>Siguiente</button>
            </div>
          </div>
        </div>
      ) : (
      <Tablero
        columnas={COLUMNAS}
        items={filtradas}
        columnaDe={(o) => o.etapa}
        alMover={alMover}
        deshabilitado={!puedeEditar}
        resumenColumna={(lista) => (lista.length ? dinero(lista.reduce((s, o) => s + Number(o.valorEstimado) * (o.moneda === 'USD' ? 7.8 : 1), 0)) : null)}
        renderTarjeta={(o) => (
          <div onClick={() => setPanelId(o.id)} className="cursor-pointer">
            <div className="flex items-start justify-between gap-1">
              <span className="font-semibold text-sm leading-tight">{o.nombre}</span>
              <span className="flex gap-1 shrink-0">
                <button
                  title="Eliminar"
                  className="text-neutral-400 hover:text-red-500 text-xs opacity-0 group-hover:opacity-100 focus:opacity-100 max-sm:opacity-100 transition-opacity"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => { e.stopPropagation(); setEliminando(o); }}
                >🗑</button>
              </span>
            </div>
            <div className="text-xs mt-0.5"><span className="text-toro-naranja dark:text-toro-naranja-claro font-medium">{o.cliente.nombre}</span> <span className="text-neutral-500">· {o.empresa.nombre}</span></div>
            <div className="flex items-center gap-2 mt-2">
              <Badge clase={o.tipo === 'RECURRENTE' ? 'bg-toro-naranja/15 text-toro-naranja-hondo dark:text-toro-naranja-claro' : 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'}>
                {o.tipo === 'RECURRENTE' ? 'Recurrente' : 'Proyecto'}
              </Badge>
              <span className="text-sm font-bold tabular-nums">{dinero(o.valorEstimado, o.moneda)}</span>
              <span className="text-xs text-neutral-500">{o.probabilidad}%</span>
            </div>
            <div className="flex items-center gap-2 mt-1.5 text-[11px] text-neutral-500">
              {o.ultimaActividad && (Date.now() - new Date(o.ultimaActividad).getTime()) < 3 * 86400000 && (
                <span className="w-2 h-2 rounded-full bg-green-500 shrink-0" title="Actividad reciente" />
              )}
              {o.archivos?.length > 0 && <span title="Tiene archivos">📎</span>}
              {o.numNotas > 0 && <span title="Tiene notas"><IconoNota className="w-3 h-3" /></span>}
              <span className="ml-auto">{(() => { const d = o.fechaEtapa ? Math.floor((Date.now() - new Date(o.fechaEtapa).getTime()) / 86400000) : null; return d == null ? '' : d <= 0 ? 'hoy' : `${d} ${d === 1 ? 'día' : 'días'} aquí`; })()}</span>
            </div>
            <div className="text-[11px] text-neutral-500 mt-1.5 space-y-0.5">
              {o.responsable && <div>Responsable: {o.responsable.nombre}</div>}
              {o.fechaCierreEstimada && <div>Cierre est.: {fechaCorta(o.fechaCierreEstimada)}</div>}
              {o.cotizaciones[0] && (
                <div onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
                  <Link className="text-[color:var(--accent-from)] hover:underline" to={`/cotizaciones/${o.cotizaciones[0].id}`}>
                    {o.cotizaciones[0].numero}
                  </Link>
                </div>
              )}
              {o.proyectos[0] && (
                <div onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
                  <Link className="text-green-600 dark:text-green-400 hover:underline" to={`/proyectos/${o.proyectos[0].id}`}>
                    Proyecto generado →
                  </Link>
                </div>
              )}
              {o.motivoPerdida && <div className="text-red-500">Motivo: {o.motivoPerdida}</div>}
              {o.notas && <div className="italic truncate" title={o.notas}>{o.notas}</div>}
            </div>
          </div>
        )}
      />
      )}

      {panelId && oportunidades.find((o) => o.id === panelId) && (
        <PanelOportunidad key={panelId} oportunidad={oportunidades.find((o) => o.id === panelId)} onCerrar={() => setPanelId(null)} />
      )}

      {/* Modal crear/editar oportunidad */}
      <Modal abierto={!!editando} titulo={editando?.id ? 'Editar oportunidad' : 'Nueva oportunidad'} onCerrar={() => setEditando(null)}>
        {editando && (
          <form onSubmit={(e) => { e.preventDefault(); guardar.mutate(editando); }} className="space-y-3">
            <ErrorAviso error={error} />
            <Campo etiqueta="Nombre del negocio">
              <input className="campo" value={editando.nombre} onChange={(e) => setEditando({ ...editando, nombre: e.target.value })} required />
            </Campo>
            <div className="grid grid-cols-2 gap-3">
              <Campo etiqueta="Empresa">
                <select className="campo" value={editando.empresaId} onChange={(e) => setEditando({ ...editando, empresaId: Number(e.target.value), clienteId: '' })}>
                  {empresas.map((em) => <option key={em.id} value={em.id}>{em.nombre}</option>)}
                </select>
              </Campo>
              <Campo etiqueta="Cliente">
                <ClienteAutocomplete
                  clientes={clientesDeEmpresa}
                  value={editando.clienteId}
                  onChange={(id) => setEditando({ ...editando, clienteId: id === '' ? '' : Number(id) })}
                  required
                />
              </Campo>
              <Campo etiqueta="Tipo de ingreso">
                <select className="campo" value={editando.tipo} onChange={(e) => setEditando({ ...editando, tipo: e.target.value })}>
                  <option value="PROYECTO">Proyecto</option>
                  <option value="RECURRENTE">Recurrente</option>
                </select>
              </Campo>
              <Campo etiqueta="Valor estimado">
                <input type="number" step="0.01" min="0" className="campo" value={editando.valorEstimado} onChange={(e) => setEditando({ ...editando, valorEstimado: e.target.value })} required />
              </Campo>
              <Campo etiqueta="Moneda">
                <select className="campo" value={editando.moneda} onChange={(e) => setEditando({ ...editando, moneda: e.target.value })}>
                  <option value="GTQ">GTQ</option>
                  <option value="USD">USD</option>
                </select>
              </Campo>
              <Campo etiqueta="Probabilidad (%)">
                <input type="number" min="0" max="100" className="campo" value={editando.probabilidad} onChange={(e) => setEditando({ ...editando, probabilidad: Number(e.target.value) })} />
              </Campo>
              <Campo etiqueta="Cierre estimado">
                <input type="date" className="campo" value={editando.fechaCierreEstimada || ''} onChange={(e) => setEditando({ ...editando, fechaCierreEstimada: e.target.value })} />
              </Campo>
            </div>
            <Campo etiqueta="Notas">
              <textarea className="campo" rows={2} value={editando.notas || ''} onChange={(e) => setEditando({ ...editando, notas: e.target.value })} />
            </Campo>
            <div className="flex justify-between gap-2 pt-2">
              {editando.id ? <button type="button" className="text-red-500 text-sm hover:underline" onClick={() => setEliminando(editando)}>Eliminar</button> : <span />}
              <div className="flex gap-2">
                <button type="button" className="boton-secundario" onClick={() => setEditando(null)}>Cancelar</button>
                <button className="boton" disabled={guardar.isPending}>Guardar</button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      <Confirmar
        abierto={!!eliminando}
        mensaje={eliminando ? `Se eliminará la oportunidad "${eliminando.nombre}" del pipeline.` : ''}
        onCerrar={() => setEliminando(null)}
        onConfirmar={() => borrar.mutate(eliminando.id)}
        pendiente={borrar.isPending}
      />

      {/* Modal motivo de pérdida */}
      <Modal abierto={!!pidiendoMotivo} titulo="Cierre perdido — ¿por qué?" onCerrar={() => setPidiendoMotivo(null)}>
        {pidiendoMotivo && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              mover.mutate({ id: pidiendoMotivo.item.id, etapa: 'CIERRE_PERDIDO', posicion: pidiendoMotivo.posicion, motivoPerdida: pidiendoMotivo.motivo });
              setPidiendoMotivo(null);
            }}
            className="space-y-3"
          >
            <p className="text-sm text-neutral-500">El negocio se agregará a la lista de reactivación para retomarlo después.</p>
            <Campo etiqueta="Motivo de la pérdida">
              <textarea className="campo" rows={3} value={pidiendoMotivo.motivo} onChange={(e) => setPidiendoMotivo({ ...pidiendoMotivo, motivo: e.target.value })} required autoFocus />
            </Campo>
            <div className="flex justify-end gap-2">
              <button type="button" className="boton-secundario" onClick={() => setPidiendoMotivo(null)}>Cancelar</button>
              <button className="boton">Registrar pérdida</button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal aviso de automatización */}
      <Modal abierto={!!aviso} titulo={aviso?.titulo} onCerrar={() => setAviso(null)}>
        {aviso && (
          <div className="space-y-4">
            <p className="text-sm">{aviso.mensaje}</p>
            <div className="flex justify-end gap-2">
              <button className="boton-secundario" onClick={() => setAviso(null)}>Cerrar</button>
              {aviso.enlace && <Link className="boton" to={aviso.enlace} onClick={() => setAviso(null)}>{aviso.textoEnlace}</Link>}
              {aviso.accion && <button className="boton" onClick={() => { aviso.accion(); setAviso(null); }}>{aviso.textoAccion}</button>}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
