import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { dinero, fechaInput, ESTADOS_COTIZACION } from '../utils/formato';
import { Campo, Badge } from './ui/Basicos';
import PanelNotas from './PanelNotas';

const ETAPA_NOMBRE = {
  CONTACTO_ESTABLECIDO: 'Contacto establecido', REUNION_AGENDADA: 'Reunión agendada',
  HACIENDO_COTIZACION: 'Haciendo cotización', COTIZACION_ENVIADA: 'Cotización enviada',
  NEGOCIO_COMENZADO: 'Negocio comenzado', CIERRE_GANADO: 'Cierre ganado', CIERRE_PERDIDO: 'Cierre perdido',
};
const ETAPA_COLOR = {
  CONTACTO_ESTABLECIDO: 'bg-neutral-600', REUNION_AGENDADA: 'bg-sky-700', HACIENDO_COTIZACION: 'bg-indigo-700',
  COTIZACION_ENVIADA: 'bg-violet-700', NEGOCIO_COMENZADO: 'bg-amber-700', CIERRE_GANADO: 'bg-green-700', CIERRE_PERDIDO: 'bg-red-800',
};

const TABS = ['Resumen', 'Actividad', 'Archivos', 'Notas'];

const ESTADO_CONTACTO_COLOR = {
  'Nuevo': 'bg-neutral-200 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300',
  'Abierto': 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  'En curso': 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  'Negocio abierto': 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300',
  'Sin calificar': 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  'Intento de contacto': 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300',
  'Conectado': 'bg-emerald-200 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300',
  'Mal momento': 'bg-rose-100 text-rose-600 dark:bg-rose-900/30 dark:text-rose-300',
};

const ACT_TIPOS = {
  LLAMADA: { icono: '📞', label: 'Llamada' },
  REUNION: { icono: '🤝', label: 'Reunión' },
  CORREO: { icono: '📧', label: 'Correo enviado' },
  WHATSAPP: { icono: '💬', label: 'WhatsApp' },
  OTRO: { icono: '📝', label: 'Otro' },
  SISTEMA: { icono: '⚙️', label: 'Sistema' },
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
    <>
      {/* Overlay (no bloquea visualmente todo el kanban) */}
      <div className="fixed inset-0 z-40 bg-black/30" onClick={onCerrar} />
      {/* Drawer */}
      <div className="fixed inset-y-0 right-0 z-50 w-full sm:w-[40%] sm:min-w-[420px] bg-white dark:bg-neutral-950 shadow-2xl border-l border-neutral-200 dark:border-neutral-800 flex flex-col animate-[deslizar_.2s_ease-out]">
        {/* Header */}
        <div className="shrink-0 p-5 border-b border-neutral-200 dark:border-neutral-800">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="!text-xl font-titulo truncate">{o.nombre}</h2>
              <div className="text-sm text-neutral-500 mt-0.5">{o.cliente?.nombre} · {o.empresa?.nombre}</div>
            </div>
            <button onClick={onCerrar} className="shrink-0 text-neutral-500 hover:text-toro-naranja dark:hover:text-toro-naranja-claro text-2xl leading-none" aria-label="Cerrar">×</button>
          </div>
          <div className="flex items-center gap-3 mt-3">
            <span className={`text-xs font-semibold text-white px-2.5 py-1 rounded-full ${ETAPA_COLOR[o.etapa] || 'bg-neutral-600'}`}>{ETAPA_NOMBRE[o.etapa] || o.etapa}</span>
            <span className="font-bold text-[color:var(--accent-from)]">{dinero(o.valorEstimado, o.moneda)}</span>
            <span className="text-xs text-neutral-500">{o.probabilidad}%</span>
          </div>
        </div>

        {/* Tabs */}
        <div className="shrink-0 flex gap-1 px-4 pt-3 border-b border-neutral-200 dark:border-neutral-800">
          {TABS.map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-3 py-2 text-sm font-medium rounded-t-lg transition ${tab === t ? 'text-[color:var(--accent-from)] border-b-2 border-[color:var(--accent-from)]' : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'}`}
            >
              {t}
            </button>
          ))}
        </div>

        {/* Cuerpo */}
        <div className="flex-1 overflow-y-auto scroll-sutil p-5">
          {tab === 'Resumen' && (
            <div className="space-y-3">
              {error && <p className="text-sm text-red-500">{error}</p>}
              <Campo etiqueta="Nombre">
                <input className="campo" value={f.nombre} onChange={(e) => set('nombre', e.target.value)} />
              </Campo>
              <div className="grid grid-cols-2 gap-3">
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
                <textarea className="campo !rounded-xl resize-none" rows={3} value={f.descripcion} onChange={(e) => set('descripcion', e.target.value)} />
              </Campo>
              <button className="boton !py-2 text-sm" disabled={guardar.isPending} onClick={() => guardar.mutate()}>Guardar cambios</button>

              {/* Acciones rápidas */}
              <div className="pt-4 mt-2 border-t border-neutral-200 dark:border-neutral-800 space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Acciones rápidas</div>
                <div className="flex flex-wrap gap-2">
                  <button className="boton-secundario !py-1.5 text-sm" onClick={() => navigate(`/cotizaciones/nueva?oportunidadId=${o.id}`)}>➕ Crear cotización</button>
                  <button className="boton-secundario !py-1.5 text-sm" onClick={() => navigate(`/proyectos?nuevoCliente=${f.clienteId}&empresaId=${o.empresaId}`)}>➕ Crear proyecto</button>
                </div>
                <div className="pt-2">
                  <div className="text-xs font-semibold uppercase tracking-wide text-neutral-500 mb-1">Cotizaciones asociadas</div>
                  {(o.cotizaciones || []).length === 0 ? (
                    <p className="text-sm text-neutral-500">Sin cotizaciones asociadas.</p>
                  ) : (
                    <div className="space-y-1">
                      {o.cotizaciones.map((c) => (
                        <button key={c.id} onClick={() => navigate(`/cotizaciones/${c.id}`)} className="w-full flex items-center justify-between gap-2 text-sm rounded-lg px-2 py-1.5 hover:bg-neutral-100 dark:hover:bg-neutral-900 transition">
                          <span className="text-[color:var(--accent-from)] font-medium">{c.numero}</span>
                          <span className="flex items-center gap-2">
                            <Badge clase={ESTADOS_COTIZACION[c.estado].clase}>{ESTADOS_COTIZACION[c.estado].nombre}</Badge>
                            <span className="text-neutral-500">{dinero((c.lineas || []).reduce((s, l) => s + Number(l.cantidad) * Number(l.precioUnitario), 0), c.moneda)}</span>
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-2">
                  <div className="text-xs font-semibold uppercase tracking-wide text-neutral-500 mb-1">Contactos asociados</div>
                  {(o.contactos || []).length === 0 ? (
                    <p className="text-sm text-neutral-500">Sin contactos asociados.</p>
                  ) : (
                    <div className="space-y-1">
                      {o.contactos.map((co) => (
                        <div key={co.id} className="flex items-center justify-between gap-2 text-sm rounded-lg px-2 py-1.5 bg-neutral-50 dark:bg-neutral-900/50">
                          <span className="flex items-center gap-2 min-w-0">
                            <span className="font-medium truncate">{co.contacto?.nombre}</span>
                            <Badge clase={ESTADO_CONTACTO_COLOR[co.contacto?.estado] || ESTADO_CONTACTO_COLOR.Nuevo}>{co.contacto?.estado}</Badge>
                          </span>
                          <button type="button" className="shrink-0 text-neutral-400 hover:text-red-500 transition" title="Desasociar" onClick={() => desasociarContacto.mutate(co.contacto?.id)}>✕</button>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="relative mt-2">
                    <input className="campo !py-1.5 text-sm" placeholder="Buscar contacto…" value={buscaContacto} onChange={(e) => setBuscaContacto(e.target.value)} />
                    {buscaContacto && (
                      <div className="absolute z-20 left-0 right-0 mt-1 max-h-48 overflow-y-auto rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-lg">
                        {contactosBusqueda.filter((c) => !idsAsociados.has(c.id)).length === 0 ? (
                          <div className="px-3 py-2 text-sm text-neutral-500">Sin resultados.</div>
                        ) : (
                          contactosBusqueda.filter((c) => !idsAsociados.has(c.id)).map((c) => (
                            <button key={c.id} type="button" onClick={() => asociarContacto.mutate(c.id)} className="w-full flex items-center justify-between gap-2 text-left px-3 py-1.5 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-900">
                              <span className="truncate">{c.nombre}</span>
                              <Badge clase={ESTADO_CONTACTO_COLOR[c.estado] || ESTADO_CONTACTO_COLOR.Nuevo}>{c.estado}</Badge>
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'Actividad' && (
            <div>
              {/* Registrar nueva actividad */}
              <div className="tarjeta mb-4 space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  {TIPOS_REGISTRABLES.map((t) => (
                    <button key={t} type="button" onClick={() => setAct((p) => ({ ...p, tipo: t }))}
                      className={`px-2.5 py-1 rounded-lg text-sm border transition ${act.tipo === t ? 'text-white border-transparent' : 'border-neutral-200 dark:border-neutral-700 hover:border-[color:var(--accent-from)]'}`}
                      style={act.tipo === t ? { backgroundImage: 'var(--accent-grad)' } : undefined}>
                      {ACT_TIPOS[t].icono} {ACT_TIPOS[t].label}
                    </button>
                  ))}
                </div>
                <textarea className="campo !rounded-xl resize-none" rows={2} placeholder="Describe la interacción…" value={act.descripcion} onChange={(e) => setAct((p) => ({ ...p, descripcion: e.target.value }))} />
                <div className="flex items-center justify-between gap-2">
                  <input type="datetime-local" className="campo !w-auto text-sm" value={act.fecha} onChange={(e) => setAct((p) => ({ ...p, fecha: e.target.value }))} />
                  <button className="boton !py-1.5 text-sm" disabled={!act.descripcion.trim() || crearAct.isPending} onClick={() => crearAct.mutate()}>Registrar actividad</button>
                </div>
              </div>

              {/* Historial */}
              {actividades.length === 0 ? (
                <p className="text-sm text-neutral-500">Sin actividad registrada.</p>
              ) : (
                <div className="space-y-2">
                  {actividades.map((a) => {
                    const cfg = ACT_TIPOS[a.tipo] || ACT_TIPOS.OTRO;
                    return (
                      <div key={a.id} className="group flex items-start gap-3 rounded-xl p-2.5 bg-neutral-100 dark:bg-neutral-900/60">
                        <span className="text-lg leading-none shrink-0">{cfg.icono}</span>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm">{a.descripcion}</p>
                          <div className="text-xs text-neutral-500 mt-0.5">{fechaRelativa(a.fecha)} · {a.autorNombre}</div>
                        </div>
                        {a.tipo !== 'SISTEMA' && (
                          <button className="opacity-0 group-hover:opacity-100 transition text-neutral-400 hover:text-red-500 text-sm" title="Eliminar" onClick={() => borrarAct.mutate(a.id)}>×</button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
          {tab === 'Archivos' && (
            <div
              className={`rounded-xl border-2 transition p-3 ${dragging ? 'border-dashed border-[color:var(--accent-from)] bg-[color:var(--accent-from)]/5' : 'border-transparent'}`}
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => { e.preventDefault(); setDragging(false); const files = Array.from(e.dataTransfer.files).filter((fl) => ['application/pdf', 'image/png', 'image/jpeg'].includes(fl.type)); if (files.length) subir.mutate(files); }}
            >
              {error && <p className="text-sm text-red-500 mb-2">{error}</p>}
              {r2 && !r2.disponible && (
                <p className="text-xs text-amber-600 dark:text-amber-400 mb-2">El almacenamiento de archivos (R2) no está configurado.</p>
              )}
              <label className={`boton-secundario !py-1.5 text-sm inline-flex items-center gap-2 cursor-pointer ${subir.isPending ? 'opacity-60' : ''}`}>
                📎 {subir.isPending ? 'Subiendo…' : 'Adjuntar archivo'}
                <input type="file" multiple accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" className="hidden"
                  disabled={subir.isPending}
                  onChange={(e) => {
                    if (!e.target.files?.length) return;
                    const files = Array.from(e.target.files);
                    e.target.value = '';
                    subir.mutate(files);
                  }} />
              </label>
              <p className="text-xs text-neutral-500 mt-1.5">o arrastra archivos aquí</p>

              <div className="mt-4">
                {(o.archivos || []).length === 0 ? (
                  <p className="text-sm text-neutral-500">Sin archivos adjuntos.</p>
                ) : (
                  <div className="space-y-2">
                    {o.archivos.map((a) => (
                      <div key={a.idx} className="group flex items-center gap-3 rounded-xl p-2.5 bg-neutral-100 dark:bg-neutral-900/60">
                        <span className="shrink-0">📄</span>
                        <button className="min-w-0 flex-1 text-left text-sm text-[color:var(--accent-from)] hover:underline truncate" onClick={() => descargarArchivo(a.idx, a.nombre)} title={a.nombre}>{a.nombre}</button>
                        <span className="text-xs text-neutral-500 shrink-0">{fmtTam(a.tam)}</span>
                        <button className="opacity-0 group-hover:opacity-100 transition text-neutral-400 hover:text-red-500 text-sm shrink-0" title="Eliminar" onClick={() => borrarArchivo.mutate(a.idx)}>×</button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
          {tab === 'Notas' && <PanelNotas entidadTipo="OPORTUNIDAD" entidadId={o.id} />}
        </div>
      </div>
    </>
  );
}
