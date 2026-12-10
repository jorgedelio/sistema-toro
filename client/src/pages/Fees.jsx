import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { dinero, fechaDia } from '../utils/formato';
import { Titulo, Modal, Tabla, Fila, Celda, Badge, Cargando, Vacio, Aviso, ErrorAviso, Interruptor } from '../components/ui/Basicos';

// Fees recurrentes (TORO Backoffice, Fase 2D). Un fee es un proyecto
// RECURRENTE: el ciclo financiero genera su cuenta cada mes en la fecha del
// próximo cobro. Crear y pausar piden la capacidad `config`.

const FACTURA = { SI: ['Con factura', 'success'], NO: ['Sin factura', undefined], POR_CONFIRMAR: ['Por confirmar', 'warning'] };
const hoyISO = () => new Date(Date.now() - 6 * 3600 * 1000).toISOString().slice(0, 10); // día GT
const mesAnio = (f) => new Date(`${String(f).slice(0, 10)}T12:00:00`).toLocaleDateString('es-GT', { month: 'short', year: 'numeric' }).replace('.', '');

function NuevoFee({ onCerrar }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [form, setForm] = useState({ clienteId: '', nombre: 'Fee mensual', valorTotal: '', moneda: 'GTQ', proximoCobro: hoyISO(), esReembolso: false });
  const [error, setError] = useState(null);
  const { data: clientes } = useQuery({
    queryKey: ['clientes', { activo: 'true' }],
    queryFn: () => api.get('/clientes', { params: { activo: 'true' } }).then((r) => r.data),
  });
  const crear = useMutation({
    mutationFn: () => api.post('/fees', form).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['fees'] });
      qc.invalidateQueries({ queryKey: ['clientes-pagos'] });
      toast('Fee creado');
      onCerrar();
    },
    onError: (e) => setError(mensajeError(e)),
  });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  return (
    <Modal abierto titulo="Nuevo fee" onCerrar={onCerrar}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); setError(null); crear.mutate(); }}>
        <ErrorAviso error={error} />
        <div>
          <label className="etiqueta" htmlFor="fee-cliente">Cliente</label>
          <select id="fee-cliente" className="campo" required value={form.clienteId} onChange={set('clienteId')}>
            <option value="">Elige un cliente…</option>
            {(clientes || []).map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        </div>
        <div>
          <label className="etiqueta" htmlFor="fee-concepto">Concepto</label>
          <input id="fee-concepto" className="campo" required value={form.nombre} onChange={set('nombre')} />
        </div>
        <div className="grid grid-cols-[1fr_auto] gap-3">
          <div>
            <label className="etiqueta" htmlFor="fee-monto">Monto mensual (IVA incluido)</label>
            <input id="fee-monto" className="campo" type="number" min="0.01" step="0.01" required value={form.valorTotal} onChange={set('valorTotal')} />
          </div>
          <div>
            <label className="etiqueta" htmlFor="fee-moneda">Moneda</label>
            <select id="fee-moneda" className="campo" value={form.moneda} onChange={set('moneda')}>
              <option value="GTQ">Q</option>
              <option value="USD">$</option>
            </select>
          </div>
        </div>
        <div>
          <label className="etiqueta" htmlFor="fee-primero">Primer cobro</label>
          <input id="fee-primero" className="campo" type="date" required value={form.proximoCobro} onChange={set('proximoCobro')} />
          <p className="text-xs text-tg-muted mt-1">Cada mes se genera la cuenta ese mismo día (si el mes es más corto, el último día).</p>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.esReembolso} onChange={set('esReembolso')} />
          Reembolso de pauta (se cobra, pero no cuenta como ingreso)
        </label>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="boton-secundario" onClick={onCerrar}>Cancelar</button>
          <button className="boton" disabled={crear.isPending}>{crear.isPending ? 'Creando…' : 'Crear fee'}</button>
        </div>
      </form>
    </Modal>
  );
}

export default function Fees() {
  const qc = useQueryClient();
  const toast = useToast();
  const { puede } = useAuth();
  const [nuevo, setNuevo] = useState(false);
  const { data, isLoading, error } = useQuery({ queryKey: ['fees'], queryFn: () => api.get('/fees').then((r) => r.data) });

  const cambiar = useMutation({
    mutationFn: ({ id, activo }) => api.patch(`/fees/${id}`, { activo }).then((r) => r.data),
    onSuccess: (fee) => {
      qc.invalidateQueries({ queryKey: ['fees'] });
      qc.invalidateQueries({ queryKey: ['pendientes'] });
      qc.invalidateQueries({ queryKey: ['clientes-pagos'] });
      toast(fee.estado === 'ACTIVO' ? `Fee activado · próximo cobro ${fechaDia(fee.proximoCobro)}` : 'Fee pausado');
    },
    onError: (e) => toast(mensajeError(e), 'error'),
  });

  if (isLoading) return <Cargando />;
  if (error) return <Aviso tono="danger">{mensajeError(error)}</Aviso>;

  return (
    <div>
      <Titulo
        descripcion={<>Se facturan solos cada mes. Activo hoy: <strong className="text-tg-ink">{dinero(data.mrr)}</strong> · por arrancar <strong className="text-tg-ink">{dinero(data.mrrPorArrancar)}</strong>. Los reembolsos de pauta no cuentan como ingreso.</>}
        accion={puede('config') && <button className="boton" onClick={() => setNuevo(true)}><Plus aria-hidden="true" /> Nuevo fee</button>}
      >
        Fees recurrentes
      </Titulo>

      {!data.cicloAutomatico && (
        <Aviso tono="info" className="mb-4">
          El ciclo financiero automático está apagado: mientras tanto los fees siguen con sus cuotas del año, como hasta ahora.
          Al encenderlo, cada cuenta se genera en su fecha y las cuotas futuras pregeneradas sin cobros pasan a la papelera.{' '}
          <Link className="underline" to="/automatizaciones">Ver automatizaciones</Link>
        </Aviso>
      )}

      {data.fees.length === 0 ? <Vacio>Aún no hay fees. Crea el primero.</Vacio> : (
        <Tabla columnas={['Cliente', 'Concepto', 'Factura', 'Monto mensual', 'Desde', 'Próximo cobro', 'Activo']}>
          {data.fees.map((f) => {
            const [factura, tono] = FACTURA[f.cliente.preferenciaFactura] || FACTURA.POR_CONFIRMAR;
            const activo = f.estado === 'ACTIVO';
            return (
              <Fila key={f.id}>
                <Celda className="font-semibold"><Link to={`/clientes/${f.cliente.id}`} className="hover:underline">{f.cliente.nombre}</Link></Celda>
                <Celda>
                  <Link to={`/proyectos/${f.id}`} className="hover:underline">{f.nombre}</Link>
                  {f.esReembolso && <span className="block"><Badge>Reembolso</Badge></span>}
                </Celda>
                <Celda><Badge tono={tono}>{factura}</Badge></Celda>
                <Celda className="tabular-nums whitespace-nowrap">{dinero(f.valorTotal, f.moneda)}</Celda>
                <Celda className="whitespace-nowrap capitalize">{mesAnio(f.fechaInicio)}{f.porArrancar && <span className="block normal-case"><Badge tono="info">Por arrancar</Badge></span>}</Celda>
                <Celda className="whitespace-nowrap">
                  {activo ? <>{fechaDia(f.proximoCobro)}{f.porFacturar && <span className="block"><Badge tono="warning">Por facturar</Badge></span>}</> : <span className="text-tg-muted">Pausado</span>}
                </Celda>
                <Celda>
                  <Interruptor activo={activo} nombre={`${f.nombre} de ${f.cliente.nombre}`} etiquetas={['Activo', 'Pausado']}
                    deshabilitado={!puede('config') || cambiar.isPending}
                    titulo={puede('config') ? (activo ? 'Pausar este fee' : 'Activar este fee') : 'Solo con permiso de configuración'}
                    onCambiar={(v) => cambiar.mutate({ id: f.id, activo: v })} />
                </Celda>
              </Fila>
            );
          })}
        </Tabla>
      )}
      {nuevo && <NuevoFee onCerrar={() => setNuevo(false)} />}
    </div>
  );
}
