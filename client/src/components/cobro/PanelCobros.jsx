import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { dinero, fechaDia } from '../../utils/formato';
import { HandCoins, X } from 'lucide-react';
import { Badge, ErrorAviso, Confirmar } from '../ui/Basicos';
import ModalCobro from './ModalCobro';

// Saldo, historial de cobros y las palancas fiscales de una cuenta por cobrar
// (+ IVA 12 %, factura emitida). Todo exige la capacidad `cobrar`; el server
// rechaza igual si alguien lo intenta sin ella.
export default function PanelCobros({ cuenta, onCambio }) {
  const qc = useQueryClient();
  const { puede } = useAuth();
  const puedeCobrar = puede('cobrar');
  const [cobrando, setCobrando] = useState(false);
  const [anulando, setAnulando] = useState(null);
  const [error, setError] = useState(null);
  const [aviso, setAviso] = useState(null);

  const actualizar = (data) => {
    qc.setQueryData(['cuota', cuenta.id], data);
    qc.invalidateQueries({ queryKey: ['cuotas'] });
    qc.invalidateQueries({ queryKey: ['cobranza'] });
    qc.invalidateQueries({ queryKey: ['pendientes'] });
    qc.invalidateQueries({ queryKey: ['clientes-pagos'] });
    qc.invalidateQueries({ queryKey: ['clientes-en-pausa'] });
    onCambio?.(data);
  };
  const accion = useMutation({
    mutationFn: ({ ruta, body }) => api.post(`/cuotas/${cuenta.id}/${ruta}`, body).then((r) => r.data),
    onSuccess: (data) => { setError(null); setAviso(data.mensaje || null); actualizar(data); },
    onError: (err) => { setAviso(null); setError(mensajeError(err)); },
  });
  const anular = useMutation({
    mutationFn: (cobroId) => api.delete(`/cuotas/${cuenta.id}/cobros/${cobroId}`).then((r) => r.data),
    onSuccess: (data) => { setAnulando(null); setError(null); actualizar(data); },
    onError: (err) => { setAnulando(null); setError(mensajeError(err)); },
  });

  const cobros = cuenta.cobros || [];
  const saldo = Number(cuenta.saldo ?? 0);
  const iva = cuenta.masIva ? Number(cuenta.monto) - Number(cuenta.base || 0) : 0;

  return (
    <div className="tg-hundida p-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-sm font-semibold">Cobros</span>
          <p className="text-xs text-tg-muted mt-0.5">
            Total {dinero(cuenta.monto, cuenta.moneda)}
            {cuenta.masIva && ` (${dinero(cuenta.base, cuenta.moneda)} + IVA ${dinero(iva, cuenta.moneda)})`}
            {' · '}cobrado {dinero(cuenta.cobrado ?? 0, cuenta.moneda)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {saldo > 0
            ? <Badge tono={cuenta.abonada ? 'info' : 'warning'}>Saldo {dinero(saldo, cuenta.moneda)}</Badge>
            : <Badge tono="success">Cobrada</Badge>}
          {puedeCobrar && saldo > 0 && (
            <button type="button" className="boton" onClick={() => setCobrando(true)}><HandCoins aria-hidden="true" /> Registrar cobro</button>
          )}
        </div>
      </div>

      <ErrorAviso error={error} />
      {aviso && <p className="text-xs text-tg-muted" role="status">{aviso}</p>}

      {cobros.length > 0 && (
        <ul className="divide-y divide-tg-line text-sm">
          {cobros.map((k) => (
            <li key={k.id} className="flex items-center justify-between gap-2 py-1.5">
              <span className="min-w-0">
                <span className="font-medium">{dinero(k.monto, cuenta.moneda)}</span>
                <span className="text-tg-muted"> · {k.forma} · {fechaDia(k.fecha)}{k.referencia ? ` · ${k.referencia}` : ''}</span>
              </span>
              {puedeCobrar && (
                <button type="button" className="tg-icono-boton chico hover:!text-tg-danger" title="Anular cobro"
                  aria-label={`Anular cobro de ${dinero(k.monto, cuenta.moneda)}`} onClick={() => setAnulando(k)}><X /></button>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap gap-2">
        {cuenta.sinFactura ? (
          <Badge>Sin factura</Badge>
        ) : (
          <>
            <button type="button" role="checkbox" aria-checked={!!cuenta.masIva} className="boton-secundario"
              disabled={!puedeCobrar || accion.isPending}
              title={cuenta.masIva ? `Lleva IVA: ${dinero(cuenta.base, cuenta.moneda)} + 12 %. Pulsa para quitarlo` : 'Agregar 12 % de IVA a esta cuenta'}
              onClick={() => accion.mutate({ ruta: 'iva' })}>
              {cuenta.masIva ? '✓ ' : ''}+ IVA 12 %
            </button>
            <button type="button" role="checkbox" aria-checked={!!cuenta.facturaEmitida} className="boton-secundario"
              disabled={!puedeCobrar || accion.isPending}
              title={cuenta.facturaEmitida ? `Emitida el ${fechaDia(cuenta.fechaFacturaEmitida)}. Pulsa para desmarcar` : 'Marcar la factura (FEL) como emitida'}
              onClick={() => accion.mutate({ ruta: 'factura-emitida' })}>
              {cuenta.facturaEmitida ? '✓ Factura emitida' : 'Factura emitida'}
            </button>
          </>
        )}
      </div>

      {cobrando && <ModalCobro cuenta={cuenta} onCerrar={() => setCobrando(false)} onCobrado={actualizar} />}
      <Confirmar
        abierto={!!anulando}
        mensaje={anulando ? `Se anulará el cobro de ${dinero(anulando.monto, cuenta.moneda)} (${anulando.forma}). El saldo vuelve a subir.` : ''}
        onCerrar={() => setAnulando(null)}
        onConfirmar={() => anular.mutate(anulando.id)}
        pendiente={anular.isPending}
      />
    </div>
  );
}
