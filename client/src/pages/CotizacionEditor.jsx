import { useEffect, useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useEmpresa } from '../context/EmpresaContext';
import { useTema } from '../context/TemaContext';
import { calcularImpuestos } from '../utils/fiscal';
import { dinero, ESTADOS_COTIZACION } from '../utils/formato';
import { ArrowRight, Check, FileDown, Plus, Send, Trash2, X } from 'lucide-react';
import { Titulo, Campo, Badge, Cargando, ErrorAviso, Confirmar, IconoDuplicar, Volver, Panel } from '../components/ui/Basicos';
import DuplicarCotizacionModal from '../components/DuplicarCotizacionModal';
import PanelNotas, { IconoNota } from '../components/PanelNotas';

const LINEA_VACIA = { descripcion: '', detalle: '', cantidad: 1, precioUnitario: '' };

export default function CotizacionEditor() {
  const { id } = useParams();
  const esNueva = id === 'nueva';
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { puedeEditar } = useAuth();
  const { empresas, empresaId } = useEmpresa();
  const { oscuro } = useTema();
  const [form, setForm] = useState(null);
  const [error, setError] = useState(null);
  const [eliminando, setEliminando] = useState(false);
  const [duplicando, setDuplicando] = useState(false);
  const [errorEliminar, setErrorEliminar] = useState(null);
  const [detallesAbiertos, setDetallesAbiertos] = useState(() => new Set()); // líneas con "detalle" revelado

  const { data: existente, isLoading } = useQuery({
    queryKey: ['cotizacion', id],
    queryFn: () => api.get(`/cotizaciones/${id}`).then((r) => r.data),
    enabled: !esNueva,
  });
  const { data: clientes = [] } = useQuery({
    queryKey: ['clientes', {}],
    queryFn: () => api.get('/clientes').then((r) => r.data),
  });
  const { data: plantillas = [] } = useQuery({
    queryKey: ['plantillas'],
    queryFn: () => api.get('/plantillas').then((r) => r.data),
  });
  const { data: oportunidad } = useQuery({
    queryKey: ['oportunidad-prefill', params.get('oportunidadId')],
    queryFn: () => api.get('/oportunidades').then((r) => r.data.find((o) => o.id === Number(params.get('oportunidadId')))),
    enabled: esNueva && !!params.get('oportunidadId'),
  });

  // Inicializar formulario
  useEffect(() => {
    if (esNueva && !form && params.get('desdeIA')) {
      // Borrador generado por el asistente de IA
      const guardado = sessionStorage.getItem('borradorIA');
      if (guardado) {
        const b = JSON.parse(guardado);
        sessionStorage.removeItem('borradorIA');
        setForm({
          empresaId: empresaId || empresas[0]?.id || '',
          clienteId: '',
          oportunidadId: null,
          tipo: b.tipo,
          moneda: b.moneda,
          plantilla: 'toro',
          plantillaId: '',
          proyectoNombre: '', descripcion: '', incluye: '', noIncluye: '',
          validezDias: 30,
          notas: b.notas || '',
          lineas: b.lineas.map((l) => ({ descripcion: l.descripcion, detalle: '', cantidad: l.cantidad, precioUnitario: l.precioUnitario })),
        });
        return;
      }
    }
    if (esNueva && !form) {
      setForm({
        empresaId: empresaId || empresas[0]?.id || '',
        clienteId: '',
        oportunidadId: params.get('oportunidadId') ? Number(params.get('oportunidadId')) : null,
        tipo: 'PROYECTO',
        moneda: 'GTQ',
        plantilla: 'toro',
        plantillaId: '',
        proyectoNombre: '', descripcion: '', incluye: '', noIncluye: '',
        validezDias: 30,
        notas: '',
        lineas: [{ ...LINEA_VACIA }],
      });
    } else if (!esNueva && existente && !form) {
      setForm({
        ...existente,
        plantillaId: existente.plantillaId || '',
        proyectoNombre: existente.proyectoNombre || '', descripcion: existente.descripcion || '',
        incluye: existente.incluye || '', noIncluye: existente.noIncluye || '',
        lineas: existente.lineas.length ? existente.lineas.map((l) => ({ descripcion: l.descripcion, detalle: l.detalle || '', cantidad: Number(l.cantidad), precioUnitario: Number(l.precioUnitario) })) : [{ ...LINEA_VACIA }],
      });
    }
  }, [esNueva, existente, form, empresas, empresaId, params]);

  // Prefill desde la oportunidad (automatización "Haciendo cotización")
  useEffect(() => {
    if (oportunidad && form && !form.clienteId) {
      setForm((f) => ({
        ...f,
        empresaId: oportunidad.empresaId,
        clienteId: oportunidad.clienteId,
        tipo: oportunidad.tipo,
        moneda: oportunidad.moneda,
        plantilla: 'toro',
        proyectoNombre: oportunidad.nombre,
        lineas: [{ descripcion: oportunidad.nombre, detalle: '', cantidad: 1, precioUnitario: Number(oportunidad.valorEstimado) || '' }],
      }));
    }
  }, [oportunidad, form]);

  const guardar = useMutation({
    mutationFn: (f) => (esNueva ? api.post('/cotizaciones', f) : api.put(`/cotizaciones/${id}`, f)),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['cotizaciones'] });
      qc.invalidateQueries({ queryKey: ['cotizacion', String(res.data.id)] });
      setError(null);
      if (esNueva) navigate(`/cotizaciones/${res.data.id}`, { replace: true });
    },
    onError: (err) => setError(mensajeError(err)),
  });

  const cambiarEstado = useMutation({
    mutationFn: (estado) => api.patch(`/cotizaciones/${id}/estado`, { estado }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['cotizacion', id] }); qc.invalidateQueries({ queryKey: ['cotizaciones'] }); },
  });

  const borrar = useMutation({
    mutationFn: () => api.delete(`/cotizaciones/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['cotizaciones'] }); navigate('/cotizaciones'); },
    onError: (err) => setErrorEliminar(mensajeError(err)),
  });

  const convertir = useMutation({
    mutationFn: () => api.post(`/cotizaciones/${id}/convertir`),
    onSuccess: (res) => navigate(`/proyectos/${res.data.id}`),
    onError: (err) => setError(mensajeError(err)),
  });

  const descargarPDF = async () => {
    try {
      const res = await api.get(`/cotizaciones/${id}/pdf`, { params: { tema: oscuro ? 'oscuro' : 'claro' }, responseType: 'blob' });
      const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      window.open(url, '_blank');
    } catch (err) {
      setError(mensajeError(err));
    }
  };

  if ((!esNueva && isLoading) || !form) return <Cargando />;

  const setLinea = (i, campo, valor) => {
    setForm({ ...form, lineas: form.lineas.map((l, j) => (j === i ? { ...l, [campo]: valor } : l)) });
  };
  const total = form.lineas.reduce((s, l) => s + (Number(l.cantidad) || 0) * (Number(l.precioUnitario) || 0), 0);
  const { base, iva, isr } = calcularImpuestos(total);
  const clientesDeEmpresa = clientes.filter((c) => c.empresaId === Number(form.empresaId));
  const estado = existente?.estado || 'BORRADOR';
  const soloLectura = !puedeEditar;

  return (
    <div className="max-w-4xl">
      <Volver to="/cotizaciones">Cotizaciones</Volver>
      <Titulo
        descripcion={!esNueva && (
          <span className="inline-flex flex-wrap items-center gap-2">
            <Badge tono={ESTADOS_COTIZACION[estado].tono}>{ESTADOS_COTIZACION[estado].nombre}</Badge>
            {existente?.cliente?.nombre && <span>{existente.cliente.nombre}</span>}
          </span>
        )}
        accion={!esNueva && (
          <>
            <button className="boton-secundario" onClick={descargarPDF}><FileDown aria-hidden="true" /> Exportar PDF</button>
            {puedeEditar && estado === 'BORRADOR' && <button className="boton-secundario" onClick={() => cambiarEstado.mutate('ENVIADA')}><Send aria-hidden="true" /> Marcar enviada</button>}
            {puedeEditar && estado === 'ENVIADA' && (
              <>
                <button className="boton-secundario" onClick={() => cambiarEstado.mutate('ACEPTADA')}><Check aria-hidden="true" /> Marcar aceptada</button>
                <button className="tg-boton-texto" data-tono="danger" onClick={() => cambiarEstado.mutate('RECHAZADA')}><X className="w-4 h-4" aria-hidden="true" /> Rechazada</button>
              </>
            )}
            {puedeEditar && estado === 'ACEPTADA' && !existente?.proyectos?.length && (
              <button className="boton" onClick={() => convertir.mutate()} disabled={convertir.isPending}>
                Convertir en proyecto <ArrowRight aria-hidden="true" />
              </button>
            )}
            {puedeEditar && (
              <button className="boton-secundario" onClick={() => setDuplicando(true)}><IconoDuplicar /> Duplicar</button>
            )}
            {puedeEditar && (
              <button className="tg-icono-boton hover:!text-tg-danger" title="Eliminar" aria-label="Eliminar cotización" onClick={() => setEliminando(true)}><Trash2 /></button>
            )}
          </>
        )}
      >
        {esNueva ? 'Nueva cotización' : existente?.numero}
      </Titulo>
      {duplicando && existente && <DuplicarCotizacionModal cotizacion={existente} onCerrar={() => setDuplicando(false)} />}
      <ErrorAviso error={error} />
      <Confirmar
        abierto={eliminando}
        mensaje={existente ? `Se eliminará la cotización ${existente.numero} con todas sus líneas.` : ''}
        onCerrar={() => { setEliminando(false); setErrorEliminar(null); }}
        onConfirmar={() => borrar.mutate()}
        pendiente={borrar.isPending}
        error={errorEliminar}
      />

      <form onSubmit={(e) => { e.preventDefault(); if (total <= 0) { setError('Agregá al menos una línea con precio mayor a 0.'); return; } guardar.mutate(form); }} className="space-y-4">
        <Panel titulo="Cliente y condiciones">
          <div className="space-y-4">
          {/* Identidad de la cotización: de qué marca y a quién (fila primaria).
              Empresa lidera porque habilita la lista de clientes. */}
          <div className="grid sm:grid-cols-2 gap-3">
            <Campo etiqueta="Empresa (marca)">
              <select className="campo" disabled={soloLectura} value={form.empresaId} onChange={(e) => setForm({ ...form, empresaId: Number(e.target.value), clienteId: '' })}>
                {empresas.map((em) => <option key={em.id} value={em.id}>{em.nombre}</option>)}
              </select>
            </Campo>
            <Campo etiqueta="Cliente">
              <select className="campo" disabled={soloLectura} value={form.clienteId} onChange={(e) => setForm({ ...form, clienteId: Number(e.target.value) })} required>
                <option value="">— Elegir —</option>
                {clientesDeEmpresa.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
            </Campo>
          </div>
          {/* Ajustes (secundarios, atenuados) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-tg-line">
            <Campo etiqueta="Tipo de ingreso">
              <select className="campo" disabled={soloLectura} value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })}>
                <option value="PROYECTO">Proyecto</option>
                <option value="RECURRENTE">Recurrente</option>
              </select>
            </Campo>
            <Campo etiqueta="Moneda">
              <select className="campo" disabled={soloLectura} value={form.moneda} onChange={(e) => setForm({ ...form, moneda: e.target.value })}>
                <option value="GTQ">GTQ</option>
                <option value="USD">USD</option>
              </select>
            </Campo>
            <Campo etiqueta="Validez (días)">
              <input type="number" min="1" className="campo" disabled={soloLectura} value={form.validezDias} onChange={(e) => setForm({ ...form, validezDias: Number(e.target.value) })} />
            </Campo>
            <Campo etiqueta="Plantilla PDF">
              <select className="campo" disabled={soloLectura} value={form.plantillaId} onChange={(e) => setForm({ ...form, plantillaId: e.target.value })}>
                <option value="">Predeterminada</option>
                {plantillas.map((p) => <option key={p.id} value={p.id}>{p.nombre}{p.porDefecto ? ' (predeterminada)' : ''}</option>)}
              </select>
            </Campo>
          </div>
          <Campo etiqueta="Notas / condiciones">
            <input className="campo" disabled={soloLectura} value={form.notas || ''} onChange={(e) => setForm({ ...form, notas: e.target.value })} />
          </Campo>
          </div>
        </Panel>

        {/* Datos del proyecto y alcance (aparecen en el PDF) */}
        <Panel titulo="Proyecto y alcance" subtitulo="Aparece en el PDF de la cotización">
          <div className="space-y-3">
          <Campo etiqueta="Nombre del proyecto">
            <input className="campo" disabled={soloLectura} value={form.proyectoNombre || ''} onChange={(e) => setForm({ ...form, proyectoNombre: e.target.value })} placeholder="Ej. Campaña de marca 2026" />
          </Campo>
          <Campo etiqueta="Descripción">
            <textarea className="campo min-h-[60px]" disabled={soloLectura} value={form.descripcion || ''} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} placeholder="Resumen del alcance del proyecto" />
          </Campo>
          <div className="grid sm:grid-cols-2 gap-3">
            <Campo etiqueta="Incluye">
              <textarea className="campo min-h-[70px]" disabled={soloLectura} value={form.incluye || ''} onChange={(e) => setForm({ ...form, incluye: e.target.value })} placeholder="Qué cubre la propuesta" />
            </Campo>
            <Campo etiqueta="No incluye">
              <textarea className="campo min-h-[70px]" disabled={soloLectura} value={form.noIncluye || ''} onChange={(e) => setForm({ ...form, noIncluye: e.target.value })} placeholder="Qué queda fuera" />
            </Campo>
          </div>
          </div>
        </Panel>

        {/* Líneas de servicio */}
        <Panel
          titulo="Líneas de servicio"
          subtitulo="Precios con IVA incluido"
          accion={!soloLectura && (
            <button type="button" className="boton-secundario" onClick={() => setForm({ ...form, lineas: [...form.lineas, { ...LINEA_VACIA }] })}>
              <Plus aria-hidden="true" /> Línea
            </button>
          )}
        >
          <div className="hidden sm:grid grid-cols-[1fr_90px_130px_120px_40px] gap-2 text-xs font-medium text-tg-muted mb-1 px-1">
            <span>Descripción</span><span>Cantidad</span><span>Precio unitario</span><span className="text-right">Total</span><span />
          </div>
          {form.lineas.map((l, i) => {
            const detalleVisible = !!l.detalle || detallesAbiertos.has(i);
            return (
            <div key={i} className="mb-3">
              {/* Apila en móvil (grid-cols-2: desc full, luego cantidad/precio y total/×); fila de 5 col desde sm */}
              <div className="grid grid-cols-2 sm:grid-cols-[1fr_90px_130px_120px_40px] gap-2 sm:items-center">
                <input className="campo col-span-2 sm:col-span-1" disabled={soloLectura} aria-label="Servicio" placeholder="Servicio…" value={l.descripcion} onChange={(e) => setLinea(i, 'descripcion', e.target.value)} required />
                <input type="number" step="0.01" min="0" className="campo" disabled={soloLectura} placeholder="Cant." aria-label="Cantidad" value={l.cantidad} onChange={(e) => setLinea(i, 'cantidad', e.target.value)} />
                <input type="number" step="0.01" min="0" className="campo" disabled={soloLectura} placeholder="Precio" aria-label="Precio unitario" value={l.precioUnitario} onChange={(e) => setLinea(i, 'precioUnitario', e.target.value)} required />
                <div className="text-left sm:text-right text-sm font-semibold tabular-nums self-center">{dinero((Number(l.cantidad) || 0) * (Number(l.precioUnitario) || 0), form.moneda)}</div>
                {!soloLectura && form.lineas.length > 1
                  ? <button type="button" className="tg-icono-boton chico justify-self-end self-center hover:!text-tg-danger" title="Quitar línea" aria-label="Quitar línea" onClick={() => setForm({ ...form, lineas: form.lineas.filter((_, j) => j !== i) })}><X /></button>
                  : <span className="hidden sm:block" />}
              </div>
              {detalleVisible ? (
                <input className="campo mt-1.5" disabled={soloLectura} aria-label="Detalle de la línea" placeholder="Detalle (descripción larga, opcional)" value={l.detalle || ''} autoFocus={detallesAbiertos.has(i) && !l.detalle} onChange={(e) => setLinea(i, 'detalle', e.target.value)} />
              ) : !soloLectura && (
                <button type="button" className="tg-boton-texto chico mt-0.5 !px-1" onClick={() => setDetallesAbiertos((s) => new Set(s).add(i))}><Plus className="w-3.5 h-3.5" aria-hidden="true" /> Detalle</button>
              )}
            </div>
            );
          })}

          {/* Totales con lógica fiscal GT */}
          <dl className="tg-hundida mt-4 ml-auto w-full sm:w-80 p-4 space-y-1.5 text-sm">
            <div className="flex justify-between"><dt className="text-tg-muted">Base imponible</dt><dd className="tabular-nums">{dinero(base, form.moneda)}</dd></div>
            <div className="flex justify-between"><dt className="text-tg-muted">IVA (12%) incluido</dt><dd className="tabular-nums">{dinero(iva, form.moneda)}</dd></div>
            <div className="flex justify-between"><dt className="text-tg-muted">ISR estimado (5% s/base)</dt><dd className="tabular-nums">{dinero(isr, form.moneda)}</dd></div>
            <div className="flex justify-between items-baseline pt-2 mt-1 border-t border-tg-line"><dt className="font-semibold">Total (IVA incluido)</dt><dd className="tg-metrica-valor !text-xl tabular-nums">{dinero(total, form.moneda)}</dd></div>
          </dl>
        </Panel>

        {!soloLectura && (
          <div className="flex justify-end gap-2">
            <button className="boton" disabled={guardar.isPending}>{esNueva ? 'Crear cotización' : 'Guardar cambios'}</button>
          </div>
        )}
      </form>

      {!esNueva && existente && (
        <section className="mt-8">
          <header className="tg-panel-cabeza">
            <h2 className="flex items-center gap-2"><IconoNota className="w-4 h-4 text-tg-accent-text" /> Notas internas</h2>
          </header>
          <PanelNotas entidadTipo="COTIZACION" entidadId={existente.id} />
        </section>
      )}
    </div>
  );
}
