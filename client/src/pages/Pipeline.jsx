import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, LayoutList, Kanban as LayoutKanban, Paperclip, Plus, Search, Trash2 } from 'lucide-react';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useEmpresa } from '../context/EmpresaContext';
import { usePersistedState } from '../hooks/usePersistedState';
import { dinero, fechaCorta, fechaInput, ETAPAS_VENTA } from '../utils/formato';
import Tablero from '../components/kanban/Tablero';
import { Titulo, Modal, Campo, Tabla, Fila, Celda, Badge, BotonesFila, Cargando, ErrorAviso, Confirmar, Segmentado, Paginacion, Vacio } from '../components/ui/Basicos';
import PanelOportunidad from '../components/PanelOportunidad';
import ClienteAutocomplete from '../components/ClienteAutocomplete';
import { IconoNota } from '../components/PanelNotas';

// Tono por etapa: progresión neutro → info → acento → ocre, y los cierres en
// éxito/peligro. Se usa en el punto del carril y en el badge de la tabla.
const TONOS = {
  CONTACTO_ESTABLECIDO: undefined,
  REUNION_AGENDADA: 'info',
  HACIENDO_COTIZACION: 'info',
  COTIZACION_ENVIADA: 'accent',
  NEGOCIO_COMENZADO: 'warning',
  CIERRE_GANADO: 'success',
  CIERRE_PERDIDO: 'danger',
};

const COLUMNAS = ETAPAS_VENTA.map((e) => ({ ...e, tono: TONOS[e.id] }));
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
          titulo: 'Negocio ganado',
          mensaje: `Se generó automáticamente el proyecto con su plan de pagos.`,
          enlace: `/proyectos/${data.proyectoCreado.id}`,
          textoEnlace: 'Ver proyecto generado',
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
      <Titulo
        descripcion="Oportunidades por etapa, de la primera conversación al cierre."
        accion={puedeEditar && <button className="boton" onClick={nuevaVacia}><Plus aria-hidden="true" /> Nueva oportunidad</button>}
      >
        Ventas
      </Titulo>
      <ErrorAviso error={error} />

      {/* Filtros + selector de vista */}
      <div className="tg-filtros">
        <div className="w-full sm:flex-1 sm:min-w-[220px]">
          <label className="etiqueta" htmlFor="ventas-buscar">Buscar</label>
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-tg-muted pointer-events-none" aria-hidden="true" />
            <input id="ventas-buscar" className="campo !pl-10" placeholder="Oportunidad o cliente…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>
        <div>
          <label className="etiqueta" htmlFor="ventas-etapa">Etapa</label>
          <select id="ventas-etapa" className="campo !w-auto" value={etapaF} onChange={(e) => setEtapaF(e.target.value)}>
            <option value="">Todas</option>
            {ETAPAS_VENTA.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
          </select>
        </div>
        <div>
          <label className="etiqueta" htmlFor="ventas-empresa">Empresa</label>
          <select id="ventas-empresa" className="campo !w-auto" value={empresaF} onChange={(e) => setEmpresaF(e.target.value)}>
            <option value="">Todas</option>
            {empresas.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
          </select>
        </div>
        <div className="sm:ml-auto">
          <Segmentado
            etiqueta="Vista"
            valor={vista}
            onCambiar={setVista}
            opciones={[
              { valor: 'tabla', etiqueta: <><LayoutList aria-hidden="true" /> Tabla</> },
              { valor: 'panel', etiqueta: <><LayoutKanban aria-hidden="true" /> Tablero</> },
            ]}
          />
        </div>
      </div>

      <p className="text-sm text-tg-muted mb-4">
        Valor abierto estimado: <span className="font-semibold text-tg-ink">{dinero(totalAbierto)}</span>
        {vista === 'panel' && puedeEditar && ' · arrastra las tarjetas entre columnas'}
      </p>

      {vista === 'tabla' ? (
        <div className="flex-1 overflow-y-auto">
          {filtradas.length === 0 ? <Vacio>No hay oportunidades con estos filtros.</Vacio> : (
            <>
              <Tabla columnas={['Oportunidad', 'Cliente', 'Etapa', 'Valor estimado', 'Probabilidad', 'Cierre estimado', '']}>
                {filtradasPagina.map((o) => (
                  <Fila key={o.id} onClick={() => setPanelId(o.id)}>
                    <Celda className="font-semibold min-w-[180px]">{o.nombre}</Celda>
                    <Celda>
                      {o.cliente.nombre}
                      <div className="text-xs text-tg-muted mt-0.5">{o.empresa.nombre}</div>
                    </Celda>
                    <Celda><Badge tono={TONOS[o.etapa]}>{ETAPA_NOMBRE[o.etapa] || o.etapa}</Badge></Celda>
                    <Celda className="font-semibold whitespace-nowrap">{dinero(aGTQ(o))}</Celda>
                    <Celda>{o.probabilidad}%</Celda>
                    <Celda className="whitespace-nowrap">{o.fechaCierreEstimada ? fechaCorta(o.fechaCierreEstimada) : '—'}</Celda>
                    <Celda>{puedeEditar && <BotonesFila onEditar={() => setPanelId(o.id)} />}</Celda>
                  </Fila>
                ))}
              </Tabla>
              <Paginacion
                pagina={paginaActual}
                totalPaginas={totalPaginas}
                onPagina={setPage}
                desde={desde}
                hasta={hasta}
                total={filtradas.length}
                nombre="oportunidades"
              />
            </>
          )}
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
              <span className="font-semibold text-sm leading-tight pt-1">{o.nombre}</span>
              {puedeEditar && (
                <button
                  type="button"
                  title="Eliminar"
                  aria-label={`Eliminar ${o.nombre}`}
                  className="tg-icono-boton chico tg-revelar -mr-1.5 -mt-1 hover:!text-tg-danger"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => { e.stopPropagation(); setEliminando(o); }}
                ><Trash2 /></button>
              )}
            </div>
            <div className="text-xs mt-0.5"><span className="text-tg-accent-text font-medium">{o.cliente.nombre}</span> <span className="text-tg-muted">· {o.empresa.nombre}</span></div>
            <div className="flex items-center gap-2 mt-2">
              <Badge tono={o.tipo === 'RECURRENTE' ? 'accent' : 'info'}>{o.tipo === 'RECURRENTE' ? 'Recurrente' : 'Proyecto'}</Badge>
              <span className="text-sm font-bold tabular-nums">{dinero(o.valorEstimado, o.moneda)}</span>
              <span className="text-xs text-tg-muted">{o.probabilidad}%</span>
            </div>
            <div className="flex items-center gap-2 mt-1.5 text-[11px] text-tg-muted">
              {o.ultimaActividad && (Date.now() - new Date(o.ultimaActividad).getTime()) < 3 * 86400000 && (
                <span className="tg-punto !w-2 !h-2" data-tono="success" role="img" title="Actividad reciente" aria-label="Actividad reciente" />
              )}
              {o.archivos?.length > 0 && <span role="img" title="Tiene archivos" aria-label="Tiene archivos"><Paperclip className="w-3.5 h-3.5" aria-hidden="true" /></span>}
              {o.numNotas > 0 && <span role="img" title="Tiene notas" aria-label="Tiene notas"><IconoNota className="w-3.5 h-3.5" /></span>}
              <span className="ml-auto">{(() => { const d = o.fechaEtapa ? Math.floor((Date.now() - new Date(o.fechaEtapa).getTime()) / 86400000) : null; return d == null ? '' : d <= 0 ? 'hoy' : `${d} ${d === 1 ? 'día' : 'días'} aquí`; })()}</span>
            </div>
            <div className="text-[11px] text-tg-muted mt-1.5 space-y-0.5">
              {o.responsable && <div>Responsable: {o.responsable.nombre}</div>}
              {o.fechaCierreEstimada && <div>Cierre est.: {fechaCorta(o.fechaCierreEstimada)}</div>}
              {o.cotizaciones[0] && (
                <div onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
                  <Link className="tg-enlace" to={`/cotizaciones/${o.cotizaciones[0].id}`}>
                    {o.cotizaciones[0].numero}
                  </Link>
                </div>
              )}
              {o.proyectos[0] && (
                <div onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
                  <Link className="tg-enlace inline-flex items-center gap-1" to={`/proyectos/${o.proyectos[0].id}`}>
                    Proyecto generado <ArrowRight className="w-3 h-3" aria-hidden="true" />
                  </Link>
                </div>
              )}
              {o.motivoPerdida && <div className="text-tg-danger">Motivo: {o.motivoPerdida}</div>}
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
              {editando.id ? <button type="button" className="tg-boton-texto" data-tono="danger" onClick={() => setEliminando(editando)}><Trash2 className="w-4 h-4" aria-hidden="true" /> Eliminar</button> : <span />}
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
            <p className="text-sm text-tg-muted">El negocio se agregará a la lista de reactivación para retomarlo después.</p>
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
