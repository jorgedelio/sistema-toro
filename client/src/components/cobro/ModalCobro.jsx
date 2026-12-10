import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../../api/client';
import { dinero } from '../../utils/formato';
import { Modal, Campo, ErrorAviso } from '../ui/Basicos';

// Formas de cobro del Backoffice (el server valida la misma lista).
export const FORMAS_COBRO = ['Transferencia', 'Cheque', 'Depósito', 'Efectivo'];

const hoyLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// Registrar un cobro total o parcial de una cuenta por cobrar (0.01 ≤ monto ≤ saldo).
// La fecha se guarda como medianoche de Guatemala (06:00Z), igual que los vencimientos.
export default function ModalCobro({ cuenta, onCerrar, onCobrado }) {
  const qc = useQueryClient();
  const saldo = Number(cuenta.saldo ?? cuenta.monto);
  const [form, setForm] = useState({ monto: saldo, forma: 'Transferencia', fecha: hoyLocal(), referencia: '' });
  const [error, setError] = useState(null);

  const cobrar = useMutation({
    mutationFn: () => api.post(`/cuotas/${cuenta.id}/cobros`, {
      monto: Number(form.monto),
      forma: form.forma,
      referencia: form.referencia.trim() || undefined,
      fecha: `${form.fecha}T06:00:00.000Z`,
    }).then((r) => r.data),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['cuotas'] });
      qc.invalidateQueries({ queryKey: ['cuota', cuenta.id] });
      qc.invalidateQueries({ queryKey: ['cobranza'] });
      qc.invalidateQueries({ queryKey: ['pendientes'] });
      qc.invalidateQueries({ queryKey: ['clientes-pagos'] });
      qc.invalidateQueries({ queryKey: ['clientes-en-pausa'] });
      onCobrado?.(data);
      onCerrar();
    },
    onError: (err) => setError(mensajeError(err)),
  });

  const cliente = cuenta.proyecto?.cliente?.nombre;
  return (
    <Modal abierto titulo={`Registrar cobro · cuenta ${cuenta.id}`} onCerrar={onCerrar}>
      {/* stopPropagation: el submit de un form dentro de un Portal sube por el árbol de
          React y dispararía el form del modal que lo contiene (p. ej. editar cuenta). */}
      <form onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); setError(null); cobrar.mutate(); }} className="space-y-3">
        <p className="text-sm text-tg-muted">
          {cliente ? `${cliente} · ` : ''}saldo <strong className="text-tg-ink">{dinero(saldo, cuenta.moneda)}</strong>
        </p>
        <ErrorAviso error={error} />
        <div className="grid grid-cols-2 gap-3">
          <Campo etiqueta="Monto">
            <input type="number" step="0.01" min="0.01" max={saldo} className="campo" value={form.monto}
              onChange={(e) => setForm({ ...form, monto: e.target.value })} required autoFocus />
          </Campo>
          <Campo etiqueta="Forma">
            <select className="campo" value={form.forma} onChange={(e) => setForm({ ...form, forma: e.target.value })}>
              {FORMAS_COBRO.map((f) => <option key={f}>{f}</option>)}
            </select>
          </Campo>
          <Campo etiqueta="Fecha del cobro">
            <input type="date" className="campo" value={form.fecha} onChange={(e) => setForm({ ...form, fecha: e.target.value })} required />
          </Campo>
          <Campo etiqueta="Referencia / boleta">
            <input className="campo" maxLength={120} value={form.referencia} onChange={(e) => setForm({ ...form, referencia: e.target.value })} />
          </Campo>
        </div>
        {Number(form.monto) > 0 && Number(form.monto) < saldo && (
          <p className="text-xs text-tg-muted">Cobro parcial: quedará un saldo de {dinero(saldo - Number(form.monto), cuenta.moneda)}.</p>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="boton-secundario" onClick={onCerrar}>Cancelar</button>
          <button className="boton" disabled={cobrar.isPending}>Registrar cobro</button>
        </div>
      </form>
    </Modal>
  );
}
