import { useEffect, useState } from 'react';
import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useEmpresa } from '../context/EmpresaContext';
import { useTema } from '../context/TemaContext';
import { calcularImpuestos } from '../utils/fiscal';
import { dinero, ESTADOS_COTIZACION } from '../utils/formato';
import { Titulo, Campo, Badge, Cargando, ErrorAviso, Confirmar, IconoDuplicar } from '../components/ui/Basicos';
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
          plantilla: 'delio',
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
        plantilla: 'delio',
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
        plantilla: oportunidad.empresa.nombre.toLowerCase().includes('universo') ? 'universo' : 'delio',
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
      <Link to="/cotizaciones" className="text-sm text-[color:var(--accent-from)] hover:underline">← Cotizaciones</Link>
      <Titulo accion={!esNueva && (
        <div className="flex flex-wrap gap-2">
          <Badge clase={`${ESTADOS_COTIZACION[estado].clase} !text-sm !px-3 !py-1`}>{ESTADOS_COTIZACION[estado].nombre}</Badge>
          <button className="boton-secundario text-sm" onClick={descargarPDF}>Exportar PDF</button>
          {puedeEditar && estado === 'BORRADOR' && <button className="boton-secundario text-sm" onClick={() => cambiarEstado.mutate('ENVIADA')}>Marcar enviada</button>}
          {puedeEditar && estado === 'ENVIADA' && (
            <>
              <button className="boton-secundario text-sm" onClick={() => cambiarEstado.mutate('ACEPTADA')}>Marcar aceptada</button>
              <button className="boton-secundario text-sm !border-red-400 text-red-500" onClick={() => cambiarEstado.mutate('RECHAZADA')}>Rechazada</button>
            </>
          )}
          {puedeEditar && estado === 'ACEPTADA' && !existente?.proyectos?.length && (
            <button className="boton text-sm" onClick={() => convertir.mutate()} disabled={convertir.isPending}>
              Convertir en proyecto →
            </button>
          )}
          {puedeEditar && (
            <button className="boton-secundario text-sm flex items-center gap-1.5" title="Duplicar" onClick={() => setDuplicando(true)}><IconoDuplicar /> Duplicar</button>
          )}
          {puedeEditar && (
            <button className="boton-secundario text-sm !border-red-400 text-red-500" title="Eliminar" onClick={() => setEliminando(true)}>🗑</button>
          )}
        </div>
      )}>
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
        <div className="tarjeta space-y-4">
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
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-neutral-200 dark:border-neutral-800">
            <Campo etiqueta="Tipo de ingreso">
              <select className="campo text-sm" disabled={soloLectura} value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })}>
                <option value="PROYECTO">Proyecto</option>
                <option value="RECURRENTE">Recurrente</option>
              </select>
            </Campo>
            <Campo etiqueta="Moneda">
              <select className="campo text-sm" disabled={soloLectura} value={form.moneda} onChange={(e) => setForm({ ...form, moneda: e.target.value })}>
                <option value="GTQ">GTQ</option>
                <option value="USD">USD</option>
              </select>
            </Campo>
            <Campo etiqueta="Validez (días)">
              <input type="number" min="1" className="campo text-sm" disabled={soloLectura} value={form.validezDias} onChange={(e) => setForm({ ...form, validezDias: Number(e.target.value) })} />
            </Campo>
            <Campo etiqueta="Plantilla PDF">
              <select className="campo text-sm" disabled={soloLectura} value={form.plantillaId} onChange={(e) => setForm({ ...form, plantillaId: e.target.value })}>
                <option value="">Predeterminada</option>
                {plantillas.map((p) => <option key={p.id} value={p.id}>{p.nombre}{p.porDefecto ? ' (predeterminada)' : ''}</option>)}
              </select>
            </Campo>
          </div>
          <Campo etiqueta="Notas / condiciones">
            <input className="campo" disabled={soloLectura} value={form.notas || ''} onChange={(e) => setForm({ ...form, notas: e.target.value })} />
          </Campo>
        </div>

        {/* Datos del proyecto y alcance (aparecen en el PDF) */}
        <div className="tarjeta space-y-3">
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

        {/* Líneas de servicio */}
        <div className="tarjeta">
          <div className="flex items-center justify-between mb-3">
            <span className="font-semibold">Líneas de servicio</span>
            {!soloLectura && (
              <button type="button" className="boton-secundario !py-1 text-sm" onClick={() => setForm({ ...form, lineas: [...form.lineas, { ...LINEA_VACIA }] })}>
                + Línea
              </button>
            )}
          </div>
          <div className="hidden sm:grid grid-cols-[1fr_90px_130px_110px_32px] gap-2 text-xs text-neutral-500 mb-1 px-1">
            <span>Descripción</span><span>Cantidad</span><span>Precio unitario</span><span className="text-right">Total</span><span />
          </div>
          {form.lineas.map((l, i) => {
            const detalleVisible = !!l.detalle || detallesAbiertos.has(i);
            return (
            <div key={i} className="mb-3">
              {/* Apila en móvil (grid-cols-2: desc full, luego cantidad/precio y total/×); fila de 5 col desde sm */}
              <div className="grid grid-cols-2 sm:grid-cols-[1fr_90px_130px_110px_32px] gap-2 sm:items-center">
                <input className="campo !py-1.5 col-span-2 sm:col-span-1" disabled={soloLectura} placeholder="Servicio…" value={l.descripcion} onChange={(e) => setLinea(i, 'descripcion', e.target.value)} required />
                <input type="number" step="0.01" min="0" className="campo !py-1.5" disabled={soloLectura} placeholder="Cant." aria-label="Cantidad" value={l.cantidad} onChange={(e) => setLinea(i, 'cantidad', e.target.value)} />
                <input type="number" step="0.01" min="0" className="campo !py-1.5" disabled={soloLectura} placeholder="Precio" aria-label="Precio unitario" value={l.precioUnitario} onChange={(e) => setLinea(i, 'precioUnitario', e.target.value)} required />
                <div className="text-left sm:text-right text-sm font-semibold tabular-nums self-center">{dinero((Number(l.cantidad) || 0) * (Number(l.precioUnitario) || 0), form.moneda)}</div>
                {!soloLectura && form.lineas.length > 1
                  ? <button type="button" className="text-red-500 justify-self-end self-center" aria-label="Quitar línea" onClick={() => setForm({ ...form, lineas: form.lineas.filter((_, j) => j !== i) })}>×</button>
                  : <span className="hidden sm:block" />}
              </div>
              {detalleVisible ? (
                <input className="campo !py-1.5 mt-1 text-sm" disabled={soloLectura} placeholder="Detalle (descripción larga, opcional)" value={l.detalle || ''} autoFocus={detallesAbiertos.has(i) && !l.detalle} onChange={(e) => setLinea(i, 'detalle', e.target.value)} />
              ) : !soloLectura && (
                <button type="button" className="mt-1 text-xs text-neutral-500 hover:text-[color:var(--accent-from)]" onClick={() => setDetallesAbiertos((s) => new Set(s).add(i))}>+ Detalle</button>
              )}
            </div>
            );
          })}

          {/* Totales con lógica fiscal GT */}
          <div className="mt-4 ml-auto w-full sm:w-80 space-y-1 text-sm border-t border-neutral-200 dark:border-neutral-800 pt-3">
            <div className="flex justify-between"><span className="text-neutral-500">Base imponible</span><span className="tabular-nums">{dinero(base, form.moneda)}</span></div>
            <div className="flex justify-between"><span className="text-neutral-500">IVA (12%) incluido</span><span className="tabular-nums">{dinero(iva, form.moneda)}</span></div>
            <div className="flex justify-between"><span className="text-neutral-500">ISR estimado (5% s/base)</span><span className="tabular-nums">{dinero(isr, form.moneda)}</span></div>
            <div className="flex justify-between font-bold text-base pt-1"><span>TOTAL (IVA incluido)</span><span className="tabular-nums">{dinero(total, form.moneda)}</span></div>
          </div>
        </div>

        {!soloLectura && (
          <div className="flex justify-end gap-2">
            <button className="boton" disabled={guardar.isPending}>{esNueva ? 'Crear cotización' : 'Guardar cambios'}</button>
          </div>
        )}
      </form>

      {!esNueva && existente && (
        <div className="mt-8">
          <h2 className="!text-xl mb-3 flex items-center gap-2"><IconoNota className="w-5 h-5 text-[color:var(--accent-from)]" /> Notas</h2>
          <PanelNotas entidadTipo="COTIZACION" entidadId={existente.id} />
        </div>
      )}
    </div>
  );
}
