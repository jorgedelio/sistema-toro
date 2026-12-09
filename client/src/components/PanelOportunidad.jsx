import { useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { dinero, fechaInput, ESTADOS_COTIZACION } from '../utils/formato';
import { CalendarCheck, FileText, Mail, MessageCircle, NotebookPen, Paperclip, Phone, Plus, Settings2, X } from 'lucide-react';
import { Campo, Badge, Cajon, ErrorAviso, Aviso } from './ui/Basicos';
import PanelNotas from './PanelNotas';
import { Flotante, enfocarItem } from './ui/Capas';
import { ESTADO_TONO } from '../utils/estadosContacto';

const ETAPA_NOMBRE = {
  CONTACTO_ESTABLECIDO: 'Contacto establecido', REUNION_AGENDADA: 'Reunión agendada',
  HACIENDO_COTIZACION: 'Haciendo cotización', COTIZACION_ENVIADA: 'Cotización enviada',
  NEGOCIO_COMENZADO: 'Negocio comenzado', CIERRE_GANADO: 'Cierre ganado', CIERRE_PERDIDO: 'Cierre perdido',
};
// Mismo tono por etapa que el tablero de Ventas
const ETAPA_TONO = {
  REUNION_AGENDADA: 'info', HACIENDO_COTIZACION: 'info', COTIZACION_ENVIADA: 'accent',
  NEGOCIO_COMENZADO: 'warning', CIERRE_GANADO: 'success', CIERRE_PERDIDO: 'danger',
};

const TABS = ['Resumen', 'Actividad', 'Archivos', 'Notas'];

const ACT_TIPOS = {
  LLAMADA: { Icono: Phone, label: 'Llamada' },
  REUNION: { Icono: CalendarCheck, label: 'Reunión' },
  CORREO: { Icono: Mail, label: 'Correo enviado' },
  WHATSAPP: { Icono: MessageCircle, label: 'WhatsApp' },
  OTRO: { Icono: NotebookPen, label: 'Otro' },
  SISTEMA: { Icono: Settings2, label: 'Sistema' },
};
const TIPOS_REGISTRABLES = ['LLAMADA', 'REUNION', 'CORREO', 'WHATSAPP', 'OTRO'];

function fechaRelativa(iso) {
  const d = new Date(iso), diff = Date.now() - d.getTime(), min = Math.floor(diff / 60000);
  if (min < 1) return 'hace un momento';
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} ${h === 1 ? 'hora' : 'horas'}`;
  const dias = Math.floor(h / 24);
  if (dias === 1) return 'ayer';
  if (dias < 7) return `hace ${dias} días`;
  return d.toLocaleDateString('es-GT', { day: 'numeric', month: 'short', year: 'numeric' });
}
const ahoraLocal = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };

const ETAPAS = Object.keys(ETAPA_NOMBRE);

export default function PanelOportunidad({ oportunidad: o, onCerrar }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [tab, setTab] = useState('Resumen');
  const [error, setError] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [f, setF] = useState(() => ({
    nombre: o.nombre, clienteId: o.clienteId, valorEstimado: Number(o.valorEstimado),
    probabilidad: o.probabilidad ?? 50, fechaCierreEstimada: fechaInput(o.fechaCierreEstimada), descripcion: o.descripcion || '',
  }));
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));

  const { data: clientes = [] } = useQuery({ queryKey: ['clientes', {}], queryFn: () => api.get('/clientes').then((r) => r.data) });
  const recargar = () => qc.invalidateQueries({ queryKey: ['oportunidades'] });

  const guardar = useMutation({
    mutationFn: () => api.put(`/oportunidades/${o.id}`, { ...o, ...f, clienteId: Number(f.clienteId) }),
    onSuccess: () => { recargar(); setError(null); },
    onError: (e) => setError(mensajeError(e)),
  });
  const cambiarEtapa = useMutation({
    mutationFn: (etapa) => api.patch(`/oportunidades/${o.id}/mover`, { etapa, posicion: 0 }),
    onSuccess: () => { recargar(); qc.invalidateQueries({ queryKey: ['proyectos'] }); },
    onError: (e) => setError(mensajeError(e)),
  });

  // Actividad
  const [act, setAct] = useState({ tipo: 'LLAMADA', descripcion: '', fecha: ahoraLocal() });
  const { data: actividades = [] } = useQuery({
    queryKey: ['actividades', o.id],
    queryFn: () => api.get(`/oportunidades/${o.id}/actividades`).then((r) => r.data),
  });
  const recargarAct = () => qc.invalidateQueries({ queryKey: ['actividades', o.id] });
  const crearAct = useMutation({
    mutationFn: () => api.post(`/oportunidades/${o.id}/actividades`, { tipo: act.tipo, descripcion: act.descripcion.trim(), fecha: act.fecha }),
    onSuccess: () => { setAct({ tipo: 'LLAMADA', descripcion: '', fecha: ahoraLocal() }); recargarAct(); },
  });
  const borrarAct = useMutation({
    mutationFn: (id) => api.delete(`/oportunidades/${o.id}/actividades/${id}`),
    onSuccess: recargarAct,
  });

  // Archivos
  const { data: r2 } = useQuery({ queryKey: ['r2-estado'], queryFn: () => api.get('/facturas/estado').then((r) => r.data) });
  const subir = useMutation({
    mutationFn: (files) => { const fd = new FormData(); files.forEach((fl) => fd.append('archivos', fl)); return api.post(`/oportunidades/${o.id}/archivo`, fd); },
    onSuccess: () => { recargar(); setError(null); },
    onError: (e) => setError(mensajeError(e)),
  });
  const borrarArchivo = useMutation({
    mutationFn: (idx) => api.delete(`/oportunidades/${o.id}/archivo/${idx}`),
    onSuccess: recargar,
  });
  const descargarArchivo = async (idx, nombre) => {
    const res = await api.get(`/oportunidades/${o.id}/archivo/${idx}`, { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };
  const fmtTam = (b) => (b == null ? '' : b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(0)} KB` : `${(b / 1048576).toFixed(1)} MB`);

  // Contactos asociados (N:M con la oportunidad)
  const [buscaContacto, setBuscaContacto] = useState('');
  const anclaContacto = useRef(null);
  const entradaContacto = useRef(null);
  const idContacto = useId();
  const { data: contactosBusqueda = [] } = useQuery({
    queryKey: ['contactos-buscar', buscaContacto],
    queryFn: () => api.get('/contactos', { params: buscaContacto ? { search: buscaContacto } : {} }).then((r) => r.data),
    enabled: tab === 'Resumen',
  });
  const asociarContacto = useMutation({
    mutationFn: (contactoId) => api.post(`/oportunidades/${o.id}/contactos`, { contactoId }),
    onSuccess: () => { recargar(); setBuscaContacto(''); },
  });
  const desasociarContacto = useMutation({
    mutationFn: (contactoId) => api.delete(`/oportunidades/${o.id}/contactos/${contactoId}`),
    onSuccess: recargar,
  });
  const idsAsociados = new Set((o.contactos || []).map((c) => c.contactoId || c.contacto?.id));

  if (!o) return null;

  return (
    <Cajon
      titulo={o.nombre}
      subtitulo={`${o.cliente?.nombre ?? ''} · ${o.empresa?.nombre ?? ''}`}
      onCerrar={onCerrar}
      pestanas={TABS}
      pestana={tab}
      onPestana={setTab}
      extra={(
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Badge tono={ETAPA_TONO[o.etapa]}>{ETAPA_NOMBRE[o.etapa] || o.etapa}</Badge>
          <span className="font-bold tabular-nums">{dinero(o.valorEstimado, o.moneda)}</span>
          <span className="text-xs text-tg-muted whitespace-nowrap">{o.probabilidad}% de probabilidad</span>
        </div>
      )}
    >
      {tab === 'Resumen' && (
        <div className="space-y-3">
          <ErrorAviso error={error} />
          <Campo etiqueta="Nombre">
            <input className="campo" value={f.nombre} onChange={(e) => set('nombre', e.target.value)} />
          </Campo>
          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
            <Campo etiqueta="Cliente">
              <select className="campo" value={f.clienteId} onChange={(e) => set('clienteId', Number(e.target.value))}>
                {clientes.filter((c) => c.empresaId === o.empresaId).map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
            </Campo>
            <Campo etiqueta="Valor estimado">
              <input type="number" step="0.01" min="0" className="campo" value={f.valorEstimado} onChange={(e) => set('valorEstimado', e.target.value)} />
            </Campo>
            <Campo etiqueta="Etapa">
              <select className="campo" value={o.etapa} onChange={(e) => cambiarEtapa.mutate(e.target.value)}>
                {ETAPAS.map((et) => <option key={et} value={et}>{ETAPA_NOMBRE[et]}</option>)}
              </select>
            </Campo>
            <Campo etiqueta="Probabilidad (%)">
              <input type="number" min="0" max="100" className="campo" value={f.probabilidad} onChange={(e) => set('probabilidad', e.target.value)} />
            </Campo>
            <Campo etiqueta="Cierre estimado">
              <input type="date" className="campo" value={f.fechaCierreEstimada || ''} onChange={(e) => set('fechaCierreEstimada', e.target.value)} />
            </Campo>
          </div>
          <Campo etiqueta="Descripción / contexto">
            <textarea className="campo resize-none" rows={3} value={f.descripcion} onChange={(e) => set('descripcion', e.target.value)} />
          </Campo>
          <button className="boton" disabled={guardar.isPending} onClick={() => guardar.mutate()}>Guardar cambios</button>

          {/* Acciones rápidas */}
          <div className="pt-5 mt-3 border-t border-tg-line space-y-5">
            <section>
              <h3 className="tg-rotulo mb-2">Acciones rápidas</h3>
              <div className="flex flex-wrap gap-2">
                <button className="boton-secundario" onClick={() => navigate(`/cotizaciones/nueva?oportunidadId=${o.id}`)}><Plus aria-hidden="true" /> Crear cotización</button>
                <button className="boton-secundario" onClick={() => navigate(`/proyectos?nuevoCliente=${f.clienteId}&empresaId=${o.empresaId}`)}><Plus aria-hidden="true" /> Crear proyecto</button>
              </div>
            </section>

            <section>
              <h3 className="tg-rotulo mb-2">Cotizaciones asociadas</h3>
              {(o.cotizaciones || []).length === 0 ? (
                <p className="text-sm text-tg-muted">Sin cotizaciones asociadas.</p>
              ) : (
                <div className="space-y-1.5">
                  {o.cotizaciones.map((c) => (
                    <button key={c.id} onClick={() => navigate(`/cotizaciones/${c.id}`)} className="tg-item justify-between !pr-3">
                      <span className="text-tg-accent-text font-semibold">{c.numero}</span>
                      <span className="flex items-center gap-2">
                        <Badge tono={ESTADOS_COTIZACION[c.estado].tono}>{ESTADOS_COTIZACION[c.estado].nombre}</Badge>
                        <span className="text-tg-muted tabular-nums">{dinero((c.lineas || []).reduce((s, l) => s + Number(l.cantidad) * Number(l.precioUnitario), 0), c.moneda)}</span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section>
              <h3 className="tg-rotulo mb-2">Contactos asociados</h3>
              {(o.contactos || []).length === 0 ? (
                <p className="text-sm text-tg-muted">Sin contactos asociados.</p>
              ) : (
                <div className="space-y-1.5">
                  {o.contactos.map((co) => (
                    <div key={co.id} className="tg-item justify-between">
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="font-medium truncate">{co.contacto?.nombre}</span>
                        <Badge tono={ESTADO_TONO[co.contacto?.estado]}>{co.contacto?.estado}</Badge>
                      </span>
                      <button type="button" className="tg-icono-boton chico hover:!text-tg-danger" title="Desasociar" aria-label={`Desasociar a ${co.contacto?.nombre}`} onClick={() => desasociarContacto.mutate(co.contacto?.id)}><X /></button>
                    </div>
                  ))}
                </div>
              )}
              <div className="relative mt-2" ref={anclaContacto}>
                <input
                  ref={entradaContacto} className="campo" role="combobox" aria-autocomplete="list"
                  aria-expanded={!!buscaContacto} aria-controls={buscaContacto ? idContacto : undefined}
                  aria-label="Buscar contacto para asociar" placeholder="Buscar contacto para asociar…"
                  value={buscaContacto} onChange={(e) => setBuscaContacto(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'ArrowDown' && buscaContacto) { e.preventDefault(); enfocarItem(document.getElementById(idContacto)); } }}
                />
                {buscaContacto && (
                  <Flotante ancla={anclaContacto} id={idContacto} role="listbox" etiqueta="Contactos" ancho="ancla" enfocar={false} entrada={entradaContacto} onCerrar={() => setBuscaContacto('')} className="max-h-52 p-1.5">
                    {contactosBusqueda.filter((c) => !idsAsociados.has(c.id)).length === 0 ? (
                      <div className="px-3 py-2 text-sm text-tg-muted">Sin resultados.</div>
                    ) : (
                      contactosBusqueda.filter((c) => !idsAsociados.has(c.id)).map((c) => (
                        <button key={c.id} type="button" role="option" aria-selected="false" onClick={() => asociarContacto.mutate(c.id)} className="tg-menu-item justify-between">
                          <span className="truncate">{c.nombre}</span>
                          <Badge tono={ESTADO_TONO[c.estado]}>{c.estado}</Badge>
                        </button>
                      ))
                    )}
                  </Flotante>
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {tab === 'Actividad' && (
        <div>
          {/* Registrar nueva actividad */}
          <div className="tg-hundida p-3 mb-4 space-y-3">
            <div className="tg-segmento flex-wrap !overflow-visible !rounded-2xl" role="group" aria-label="Tipo de actividad">
              {TIPOS_REGISTRABLES.map((t) => {
                const { Icono, label } = ACT_TIPOS[t];
                return (
                  <button key={t} type="button" aria-pressed={act.tipo === t} onClick={() => setAct((p) => ({ ...p, tipo: t }))}>
                    <Icono aria-hidden="true" /> {label}
                  </button>
                );
              })}
            </div>
            <textarea className="campo resize-none" rows={2} aria-label="Descripción de la actividad" placeholder="Describe la interacción…" value={act.descripcion} onChange={(e) => setAct((p) => ({ ...p, descripcion: e.target.value }))} />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <input type="datetime-local" aria-label="Fecha de la actividad" className="campo !w-auto" value={act.fecha} onChange={(e) => setAct((p) => ({ ...p, fecha: e.target.value }))} />
              <button className="boton" disabled={!act.descripcion.trim() || crearAct.isPending} onClick={() => crearAct.mutate()}>Registrar actividad</button>
            </div>
          </div>

          {/* Historial */}
          {actividades.length === 0 ? (
            <p className="text-sm text-tg-muted">Sin actividad registrada.</p>
          ) : (
            <ol className="divide-y divide-tg-line">
              {actividades.map((a) => {
                const { Icono, label } = ACT_TIPOS[a.tipo] || ACT_TIPOS.OTRO;
                return (
                  <li key={a.id} className="group flex items-start gap-3 py-2.5 first:pt-0">
                    <span className="grid place-items-center w-8 h-8 shrink-0 rounded-full bg-tg-inner border border-tg-line text-tg-muted" role="img" aria-label={label} title={label}>
                      <Icono className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm">{a.descripcion}</p>
                      <div className="text-xs text-tg-muted mt-0.5">{fechaRelativa(a.fecha)} · {a.autorNombre}</div>
                    </div>
                    {a.tipo !== 'SISTEMA' && (
                      <button className="tg-icono-boton chico tg-revelar hover:!text-tg-danger" title="Eliminar" aria-label="Eliminar actividad" onClick={() => borrarAct.mutate(a.id)}><X /></button>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      )}

      {tab === 'Archivos' && (
        <div
          className="tg-soltar"
          data-activa={dragging ? '' : undefined}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); const files = Array.from(e.dataTransfer.files).filter((fl) => ['application/pdf', 'image/png', 'image/jpeg'].includes(fl.type)); if (files.length) subir.mutate(files); }}
        >
          <ErrorAviso error={error} />
          {r2 && !r2.disponible && (
            <Aviso tono="warning" className="mb-3">El almacenamiento de archivos (R2) no está configurado.</Aviso>
          )}
          <label className={`boton-secundario cursor-pointer ${subir.isPending ? 'opacity-60' : ''}`}>
            <Paperclip aria-hidden="true" /> {subir.isPending ? 'Subiendo…' : 'Adjuntar archivo'}
            <input type="file" multiple accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" className="hidden"
              disabled={subir.isPending}
              onChange={(e) => {
                if (!e.target.files?.length) return;
                const files = Array.from(e.target.files);
                e.target.value = '';
                subir.mutate(files);
              }} />
          </label>
          <p className="text-xs text-tg-muted mt-2">o arrastra archivos PDF, PNG o JPG aquí</p>

          <div className="mt-4">
            {(o.archivos || []).length === 0 ? (
              <p className="text-sm text-tg-muted">Sin archivos adjuntos.</p>
            ) : (
              <div className="space-y-1.5">
                {o.archivos.map((a) => (
                  <div key={a.idx} className="group tg-item">
                    <FileText className="w-4 h-4 shrink-0 text-tg-muted" aria-hidden="true" />
                    <button className="min-w-0 flex-1 text-left tg-enlace truncate" onClick={() => descargarArchivo(a.idx, a.nombre)} title={a.nombre}>{a.nombre}</button>
                    <span className="text-xs text-tg-muted shrink-0">{fmtTam(a.tam)}</span>
                    <button className="tg-icono-boton chico tg-revelar hover:!text-tg-danger" title="Eliminar" aria-label={`Eliminar ${a.nombre}`} onClick={() => borrarArchivo.mutate(a.idx)}><X /></button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      {tab === 'Notas' && <PanelNotas entidadTipo="OPORTUNIDAD" entidadId={o.id} />}
    </Cajon>
  );
}
