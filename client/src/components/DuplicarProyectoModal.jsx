import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { useToast } from '../context/ToastContext';
import { Modal, Campo, ErrorAviso } from './ui/Basicos';

// Modal "Duplicar proyecto": campos prellenados editables. Copia cuotas y costos directos en el backend.
export default function DuplicarProyectoModal({ proyecto, onCerrar }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const [error, setError] = useState(null);

  const { data: empresas = [] } = useQuery({ queryKey: ['empresas'], queryFn: () => api.get('/empresas').then((r) => r.data) });
  const { data: clientes = [] } = useQuery({ queryKey: ['clientes', {}], queryFn: () => api.get('/clientes').then((r) => r.data) });

  const [f, setF] = useState(() => ({
    nombre: `${proyecto.nombre} (copia)`,
    empresaId: proyecto.empresaId,
    clienteId: proyecto.clienteId,
    tipo: proyecto.tipo,
    valorTotal: Number(proyecto.valorTotal),
    moneda: proyecto.moneda,
    fechaInicio: new Date().toISOString().slice(0, 10),
    fechaFin: '',
    margenObjetivo: proyecto.margenObjetivo != null ? Number(proyecto.margenObjetivo) : '',
  }));
  const set = (k, v) => setF((prev) => ({ ...prev, [k]: v }));

  const duplicar = useMutation({
    mutationFn: () => api.post(`/proyectos/${proyecto.id}/duplicar`, f).then((r) => r.data),
    onSuccess: (d) => {
      qc.invalidateQueries({ queryKey: ['proyectos'] });
      onCerrar();
      toast('Proyecto duplicado correctamente');
      navigate(`/proyectos/${d.id}`);
    },
    onError: (err) => setError(mensajeError(err)),
  });

  const clientesEmp = clientes.filter((c) => c.empresaId === Number(f.empresaId));

  return (
    <Modal abierto titulo="Duplicar proyecto" onCerrar={onCerrar} ancho="max-w-2xl">
      <form onSubmit={(e) => { e.preventDefault(); duplicar.mutate(); }} className="space-y-3">
        <ErrorAviso error={error} />
        <Campo etiqueta="Nombre">
          <input className="campo" value={f.nombre} onChange={(e) => set('nombre', e.target.value)} required />
        </Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo etiqueta="Empresa">
            <select className="campo" value={f.empresaId} onChange={(e) => set('empresaId', Number(e.target.value))}>
              {empresas.map((em) => <option key={em.id} value={em.id}>{em.nombre}</option>)}
            </select>
          </Campo>
          <Campo etiqueta="Cliente">
            <select className="campo" value={f.clienteId} onChange={(e) => set('clienteId', Number(e.target.value))}>
              {clientesEmp.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          </Campo>
          <Campo etiqueta="Tipo">
            <select className="campo" value={f.tipo} onChange={(e) => set('tipo', e.target.value)}>
              <option value="PROYECTO">Proyecto</option>
              <option value="RECURRENTE">Recurrente</option>
            </select>
          </Campo>
          <Campo etiqueta="Moneda">
            <select className="campo" value={f.moneda} onChange={(e) => set('moneda', e.target.value)}>
              <option value="GTQ">GTQ</option>
              <option value="USD">USD</option>
            </select>
          </Campo>
          <Campo etiqueta="Valor total">
            <input type="number" step="0.01" min="0" className="campo" value={f.valorTotal} onChange={(e) => set('valorTotal', e.target.value)} />
          </Campo>
          <Campo etiqueta="Margen objetivo (%)">
            <input type="number" step="0.01" className="campo" value={f.margenObjetivo} onChange={(e) => set('margenObjetivo', e.target.value)} />
          </Campo>
          <Campo etiqueta="Fecha de inicio">
            <input type="date" className="campo" value={f.fechaInicio} onChange={(e) => set('fechaInicio', e.target.value)} />
          </Campo>
          {f.tipo === 'PROYECTO' && (
            <Campo etiqueta="Fecha de fin (opcional)">
              <input type="date" className="campo" value={f.fechaFin} onChange={(e) => set('fechaFin', e.target.value)} />
            </Campo>
          )}
        </div>
        <p className="text-xs text-neutral-500">Se copian el plan de pagos (fechas reseteadas) y los costos directos. No se copian pagos ni archivos; el nuevo proyecto inicia en estado Activo.</p>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="boton-secundario" onClick={onCerrar}>Cancelar</button>
          <button className="boton" disabled={duplicar.isPending}>Duplicar proyecto</button>
        </div>
      </form>
    </Modal>
  );
}
