import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { fechaInput, dinero } from '../utils/formato';
import { Download, Trash2, Upload } from 'lucide-react';
import { Modal, Campo, Badge, ErrorAviso, Confirmar } from './ui/Basicos';
import PanelNotas, { IconoNota } from './PanelNotas';
import PanelCobros from './cobro/PanelCobros';
import { useAuth } from '../context/AuthContext';

const MAX_ARCHIVO = 10 * 1024 * 1024;
const TIPOS_OK = ['application/pdf', 'image/png', 'image/jpeg'];

// Segmento de ruta en /api/facturas: la factura es 'archivo', el comprobante 'comprobante'
const segmento = (tipo) => (tipo === 'factura' ? 'archivo' : 'comprobante');

// Modal completo de edición de una cuota/factura (modelo CuotaPago), reutilizado por
// el módulo de Facturas y por el plan de pagos del detalle de Proyecto.
// Props: factura (datos de la cuota), onClose (cerrar), onGuardado (refrescar al guardar).
export default function ModalEditarFactura({ factura, onClose, onGuardado }) {
  const qc = useQueryClient();

  // Se recarga la cuota fresca por id para tener metadatos de archivos y estado
  // derivado de forma consistente (el detalle de Proyecto entrega la cuota "cruda").
  const { data: cuota = factura } = useQuery({
    queryKey: ['cuota', factura.id],
    queryFn: () => api.get(`/cuotas/${factura.id}`).then((r) => r.data),
    initialData: factura,
  });

  const { puede } = useAuth();
  // Lo que viene del server (incluye cambios hechos desde el panel de cobros):
  // al guardar solo se envían los campos que el usuario cambió respecto de esto,
  // así un estado viejo del formulario nunca deshace un cobro recién registrado.
  const inicialDe = (c) => ({
    descripcion: c.descripcion || '',
    monto: Number(c.monto),
    base: c.base != null ? Number(c.base) : '',
    moneda: c.moneda,
    estado: c.estadoDerivado || c.estado || 'PENDIENTE',
    numeroFactura: c.numeroFactura || '',
    fechaEnvio: fechaInput(c.fechaEnvio),
    fechaVencimiento: fechaInput(c.fechaVencimiento),
    fechaPago: fechaInput(c.fechaPago),
    sinFactura: !!c.sinFactura,
    reembolso: !!c.reembolso,
  });
  const [inicial, setInicial] = useState(() => inicialDe(factura));
  const [form, setForm] = useState({
    id: factura.id,
    base: factura.base != null ? Number(factura.base) : '',
    sinFactura: !!factura.sinFactura,
    reembolso: !!factura.reembolso,
    descripcion: factura.descripcion || '',
    monto: Number(factura.monto),
    moneda: factura.moneda,
    estado: factura.estadoDerivado || factura.estado || 'PENDIENTE', // PENDIENTE | ENVIADA | PAGADA | VENCIDA
    numeroFactura: factura.numeroFactura || '',
    fechaEnvio: fechaInput(factura.fechaEnvio),
    fechaVencimiento: fechaInput(factura.fechaVencimiento),
    fechaPago: fechaInput(factura.fechaPago),
  });
  const [error, setError] = useState(null);
  const [errorArchivo, setErrorArchivo] = useState(null);
  const [confirmarEliminar, setConfirmarEliminar] = useState(false);

  const refrescar = () => {
    qc.invalidateQueries({ queryKey: ['cuota', factura.id] });
    onGuardado?.();
  };

  // Tras un cobro / IVA / factura emitida: el formulario toma los valores nuevos
  // de los campos que el usuario no estaba editando.
  const alCambiarCobros = (c) => {
    const nuevo = inicialDe(c);
    setForm((f) => {
      const r = { ...f };
      for (const k of ['monto', 'base', 'estado', 'fechaPago', 'numeroFactura']) {
        if (String(f[k]) === String(inicial[k])) r[k] = nuevo[k];
      }
      return r;
    });
    setInicial(nuevo);
  };
  const cambios = () => {
    const d = {};
    for (const [k, v] of Object.entries(form)) {
      if (k === 'id' || String(v) === String(inicial[k])) continue;
      d[k] = v;
    }
    // Con IVA agregado se edita la base; el server recalcula el total.
    if (cuota.masIva) delete d.monto; else delete d.base;
    // La fecha de pago acompaña al estado PAGADA (o corrige la de una pagada).
    if (d.fechaPago !== undefined && form.estado === 'PAGADA') d.estado = 'PAGADA';
    return d;
  };

  const guardar = useMutation({
    mutationFn: (datos) => api.put(`/cuotas/${factura.id}`, datos),
    onSuccess: () => { refrescar(); setError(null); onClose(); },
    onError: (err) => setError(mensajeError(err)),
  });
  const borrar = useMutation({
    mutationFn: () => api.delete(`/cuotas/${factura.id}`),
    onSuccess: () => { refrescar(); setConfirmarEliminar(false); onClose(); },
    onError: (err) => setError(mensajeError(err)),
  });

  const campoArr = (tipo) => (tipo === 'factura' ? 'archivosFactura' : 'archivosComprobante');
  const subir = useMutation({
    mutationFn: ({ tipo, files }) => {
      const fd = new FormData();
      files.forEach((f) => fd.append('archivos', f));
      return api.post(`/facturas/${factura.id}/${segmento(tipo)}`, fd).then((r) => r.data);
    },
    onSuccess: (data, { tipo }) => {
      qc.setQueryData(['cuota', factura.id], (prev) => prev && { ...prev, [campoArr(tipo)]: data.archivos });
      onGuardado?.();
    },
    onError: (err) => setErrorArchivo(mensajeError(err)),
  });
  const quitar = useMutation({
    mutationFn: ({ tipo, idx }) => api.delete(`/facturas/${factura.id}/${segmento(tipo)}/${idx}`).then((r) => r.data),
    onSuccess: (data, { tipo }) => {
      qc.setQueryData(['cuota', factura.id], (prev) => prev && { ...prev, [campoArr(tipo)]: data.archivos });
      onGuardado?.();
    },
    onError: (err) => setErrorArchivo(mensajeError(err)),
  });

  const elegir = (tipo) => (e) => {
    const files = [...(e.target.files || [])];
    e.target.value = '';
    setErrorArchivo(null);
    if (!files.length) return;
    for (const f of files) {
      if (!TIPOS_OK.includes(f.type)) return setErrorArchivo('Cada archivo debe ser PDF, PNG o JPG');
      if (f.size > MAX_ARCHIVO) return setErrorArchivo(`"${f.name}" supera el límite de 10 MB`);
    }
    subir.mutate({ tipo, files });
  };

  const descargar = async (tipo, idx) => {
    const res = await api.get(`/facturas/${factura.id}/${segmento(tipo)}/${idx}`, { responseType: 'blob' });
    window.open(URL.createObjectURL(res.data), '_blank');
  };

  const SeccionArchivo = ({ tipo, titulo, archivos }) => (
    <div className="tg-hundida p-3">
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-sm font-semibold">{titulo}</span>
        {archivos.length > 0 && (
          <Badge tono="success">{archivos.length} {archivos.length === 1 ? 'archivo' : 'archivos'}</Badge>
        )}
      </div>
      {archivos.length === 0
        ? <p className="text-xs text-tg-muted mb-2">Sin archivos.</p>
        : (
          <ul className="mb-2 divide-y divide-tg-line">
            {archivos.map((a) => (
              <li key={a.idx} className="flex items-center justify-between gap-2 text-sm py-1">
                <span className="truncate" title={a.nombre}>{a.nombre}</span>
                <span className="flex shrink-0">
                  <button type="button" className="tg-icono-boton chico" title="Descargar" aria-label={`Descargar ${a.nombre}`} onClick={() => descargar(tipo, a.idx)}><Download /></button>
                  <button type="button" className="tg-icono-boton chico hover:!text-tg-danger" title="Quitar" aria-label={`Quitar ${a.nombre}`} onClick={() => quitar.mutate({ tipo, idx: a.idx })}><Trash2 /></button>
                </span>
              </li>
            ))}
          </ul>
        )}
      <label className="boton-secundario cursor-pointer">
        <Upload aria-hidden="true" /> {subir.isPending ? 'Subiendo…' : 'Subir archivo(s)'}
        <input type="file" multiple accept="application/pdf,image/png,image/jpeg,.pdf,.png,.jpg,.jpeg" className="hidden" onChange={elegir(tipo)} />
      </label>
    </div>
  );

  const titulo = cuota.proyecto?.nombre ? `Factura — ${cuota.proyecto.nombre}` : `Factura — ${form.descripcion || `Cuota ${cuota.numero ?? ''}`}`;

  return (
    <Modal abierto titulo={titulo} onCerrar={onClose} ancho="max-w-xl">
      <form onSubmit={(e) => { e.preventDefault(); const d = cambios(); if (Object.keys(d).length) guardar.mutate(d); else onClose(); }} className="space-y-3">
        <ErrorAviso error={error} />
        <Campo etiqueta="Descripción">
          <input className="campo" value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} placeholder={`Cuota ${cuota.numero ?? ''}`} />
        </Campo>
        <div className="grid grid-cols-2 gap-3">
          {cuota.masIva ? (
            <Campo etiqueta="Monto sin IVA">
              <input type="number" step="0.01" min="0.01" className="campo" value={form.base} onChange={(e) => setForm({ ...form, base: e.target.value })} required />
              <span className="text-xs text-tg-muted">Total con IVA: {dinero(Math.round(Number(form.base || 0) * 112) / 100, cuota.moneda)}</span>
            </Campo>
          ) : (
            <Campo etiqueta="Monto">
              <input type="number" step="0.01" min="0" className="campo" value={form.monto} onChange={(e) => setForm({ ...form, monto: e.target.value })} required />
            </Campo>
          )}
          <Campo etiqueta="Estado">
            <select className="campo" value={form.estado} onChange={(e) => setForm({ ...form, estado: e.target.value })}>
              <option value="PENDIENTE">Pendiente</option>
              <option value="ENVIADA">Enviada</option>
              <option value="PAGADA">Pagada</option>
              <option value="VENCIDA">Vencida</option>
            </select>
          </Campo>
          <Campo etiqueta="Fecha de envío">
            <input type="date" className="campo" value={form.fechaEnvio} onChange={(e) => setForm({ ...form, fechaEnvio: e.target.value })} />
          </Campo>
          <Campo etiqueta="Fecha de vencimiento">
            <input type="date" className="campo" value={form.fechaVencimiento} onChange={(e) => setForm({ ...form, fechaVencimiento: e.target.value })} required />
          </Campo>
          <Campo etiqueta="Fecha de pago">
            <input type="date" className="campo" value={form.fechaPago} onChange={(e) => setForm({ ...form, fechaPago: e.target.value })} disabled={form.estado === 'PENDIENTE' || form.estado === 'ENVIADA'} />
          </Campo>
          <Campo etiqueta="Número de factura">
            <input className="campo" value={form.numeroFactura} onChange={(e) => setForm({ ...form, numeroFactura: e.target.value })} placeholder="FEL-001" />
          </Campo>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={form.sinFactura} disabled={!puede('cobrar') || (!form.sinFactura && (cuota.masIva || cuota.facturaEmitida))}
              onChange={(e) => setForm({ ...form, sinFactura: e.target.checked })} />
            Sin factura (no lleva IVA ni FEL)
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={form.reembolso} onChange={(e) => setForm({ ...form, reembolso: e.target.checked })} />
            Reembolso de pauta (no es ingreso)
          </label>
        </div>


        {/* Sus acciones son inmediatas (botones type="button"); el form de ModalCobro
            corta la propagación del submit para no disparar «Guardar». */}
        {cuota.cobros && <PanelCobros cuenta={cuota} onCambio={alCambiarCobros} />}

        <ErrorAviso error={errorArchivo} />
        <div className="grid sm:grid-cols-2 gap-3">
          <SeccionArchivo tipo="factura" titulo="Factura PDF" archivos={cuota.archivosFactura || []} />
          <SeccionArchivo tipo="comprobante" titulo="Comprobante de pago" archivos={cuota.archivosComprobante || []} />
        </div>

        <div className="flex justify-between gap-2 pt-2">
          <button type="button" className="tg-boton-texto" data-tono="danger" onClick={() => setConfirmarEliminar(true)}><Trash2 className="w-4 h-4" aria-hidden="true" /> Eliminar</button>
          <div className="flex gap-2">
            <button type="button" className="boton-secundario" onClick={onClose}>Cancelar</button>
            <button className="boton" disabled={guardar.isPending}>Guardar</button>
          </div>
        </div>
      </form>

      <div className="mt-6 pt-4 border-t border-tg-line">
        <h3 className="font-semibold mb-3 flex items-center gap-2"><IconoNota className="w-4 h-4 text-tg-accent-text" aria-hidden="true" /> Notas</h3>
        <PanelNotas entidadTipo="FACTURA" entidadId={factura.id} />
      </div>

      <Confirmar
        abierto={confirmarEliminar}
        mensaje={`Se eliminará la factura "${form.descripcion || `Cuota ${cuota.numero ?? ''}`}".`}
        onCerrar={() => setConfirmarEliminar(false)}
        onConfirmar={() => borrar.mutate()}
        pendiente={borrar.isPending}
      />
    </Modal>
  );
}
