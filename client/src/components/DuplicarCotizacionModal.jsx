import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { useToast } from '../context/ToastContext';
import { Modal, Campo, ErrorAviso } from './ui/Basicos';

// Modal "Duplicar cotización": copia las líneas; la nueva nace en estado Borrador con número nuevo.
export default function DuplicarCotizacionModal({ cotizacion, onCerrar }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const [error, setError] = useState(null);

  const { data: empresas = [] } = useQuery({ queryKey: ['empresas'], queryFn: () => api.get('/empresas').then((r) => r.data) });
  const { data: clientes = [] } = useQuery({ queryKey: ['clientes', {}], queryFn: () => api.get('/clientes').then((r) => r.data) });
  const { data: plantillas = [] } = useQuery({ queryKey: ['plantillas'], queryFn: () => api.get('/plantillas').then((r) => r.data) });

  const [f, setF] = useState(() => ({
    empresaId: cotizacion.empresaId,
    clienteId: cotizacion.clienteId,
    fecha: new Date().toISOString().slice(0, 10),
    plantillaId: cotizacion.plantillaId || '',
  }));
  const set = (k, v) => setF((prev) => ({ ...prev, [k]: v }));

  const duplicar = useMutation({
    mutationFn: () => api.post(`/cotizaciones/${cotizacion.id}/duplicar`, {
      empresaId: f.empresaId, clienteId: f.clienteId, fecha: f.fecha,
      plantillaId: f.plantillaId || null,
    }).then((r) => r.data),
    onSuccess: (d) => {
      qc.invalidateQueries({ queryKey: ['cotizaciones'] });
      onCerrar();
      toast('Cotización duplicada correctamente');
      navigate(`/cotizaciones/${d.id}`);
    },
    onError: (err) => setError(mensajeError(err)),
  });

  const clientesEmp = clientes.filter((c) => c.empresaId === Number(f.empresaId));

  return (
    <Modal abierto titulo="Duplicar cotización" onCerrar={onCerrar} ancho="max-w-xl">
      <form onSubmit={(e) => { e.preventDefault(); duplicar.mutate(); }} className="space-y-3">
        <ErrorAviso error={error} />
        <div className="grid grid-cols-2 gap-3">
          <Campo etiqueta="Empresa emisora">
            <select className="campo" value={f.empresaId} onChange={(e) => set('empresaId', Number(e.target.value))}>
              {empresas.map((em) => <option key={em.id} value={em.id}>{em.nombre}</option>)}
            </select>
          </Campo>
          <Campo etiqueta="Cliente">
            <select className="campo" value={f.clienteId} onChange={(e) => set('clienteId', Number(e.target.value))}>
              {clientesEmp.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          </Campo>
          <Campo etiqueta="Fecha">
            <input type="date" className="campo" value={f.fecha} onChange={(e) => set('fecha', e.target.value)} />
          </Campo>
          <Campo etiqueta="Estado">
            <input className="campo" value="Borrador" disabled />
          </Campo>
          <div className="col-span-2">
            <Campo etiqueta="Plantilla">
              <select className="campo" value={f.plantillaId} onChange={(e) => set('plantillaId', e.target.value)}>
                <option value="">Delio (por defecto)</option>
                {plantillas.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
              </select>
            </Campo>
          </div>
        </div>
        <p className="text-xs text-neutral-500">Se copian todas las líneas de servicio y el contenido. El número correlativo se asigna automáticamente.</p>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="boton-secundario" onClick={onCerrar}>Cancelar</button>
          <button className="boton" disabled={duplicar.isPending}>Duplicar cotización</button>
        </div>
      </form>
    </Modal>
  );
}
