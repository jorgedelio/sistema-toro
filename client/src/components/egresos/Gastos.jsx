// Piezas compartidas de Cuentas por pagar y Aprobaciones (TORO Backoffice, Fase 3A).
// Flujo: Registrar → (a6 si trae factura y no pasa el umbral) → Gerencia aprueba
// → Contabilidad paga. Sin factura no se paga. Los botones siguen las
// capacidades de la sesión; el server rechaza igual (403/409 con mensaje).
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Modal, Badge, ErrorAviso } from '../ui/Basicos';

export const ESTADOS_GASTO = {
  POR_APROBAR: { etiqueta: 'Por aprobar', tono: 'warning' },
  APROBADA: { etiqueta: 'Aprobada', tono: 'accent' },
  PAGADA: { etiqueta: 'Pagada', tono: 'success' },
  RECHAZADA: { etiqueta: 'Rechazada', tono: undefined },
};
export const gastoAbierto = (g) => g.estadoPago === 'POR_APROBAR' || g.estadoPago === 'APROBADA';
// Día GT dentro de n días (el vencimiento por defecto: 15)
const enDias = (n) => new Date(Date.now() - 6 * 3600 * 1000 + n * 86400000).toISOString().slice(0, 10);

export function EstadoGasto({ gasto }) {
  const e = ESTADOS_GASTO[gasto.estadoPago] || ESTADOS_GASTO.PAGADA;
  return <Badge tono={e.tono}>{e.etiqueta}</Badge>;
}

/** Factura del proveedor: número, o «Falta» / «Solicitada» en los gastos abiertos. */
export function FacturaGasto({ gasto }) {
  if (gasto.numeroFactura) return <span className="tabular-nums">{gasto.numeroFactura}</span>;
  if (!gastoAbierto(gasto)) return <span className="text-tg-muted">—</span>;
  return (
    <span title={gasto.facturaPedida ? 'Ya se preparó el mensaje para pedírsela al proveedor' : 'Sin factura no se paga'}>
      <Badge tono="danger">{gasto.facturaPedida ? 'Solicitada' : 'Falta'}</Badge>
    </span>
  );
}

/** Mutaciones del flujo; todas refrescan costos, la Bandeja y Aprobaciones. */
export function useAccionesGasto() {
  const qc = useQueryClient();
  const toast = useToast();
  const refrescar = (r) => {
    ['costos', 'pendientes', 'aprobaciones', 'bitacora-gastos'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
    if (r?.mensaje) toast(r.mensaje);
  };
  const opciones = (ruta) => ({
    mutationFn: ({ id, ...body }) => api.post(`/costos/${id}/${ruta}`, body).then((r) => r.data),
    onSuccess: refrescar,
    onError: (e) => toast(mensajeError(e), 'error'),
  });
  const aprobar = useMutation(opciones('aprobar'));
  const rechazar = useMutation(opciones('rechazar'));
  const pagar = useMutation(opciones('pagar'));
  return { aprobar, rechazar, pagar, refrescar };
}

/** Botones de la fila según estado y capacidades. */
export function AccionesGasto({ gasto, acciones, onFactura }) {
  const { puede } = useAuth();
  const ocupado = acciones.aprobar.isPending || acciones.pagar.isPending || acciones.rechazar.isPending;
  const detener = (fn) => (e) => { e.stopPropagation(); fn(); };
  const clase = 'boton-secundario !py-1 !px-2 text-xs whitespace-nowrap';
  const nombre = (accion) => `${accion}: gasto N.º ${gasto.id}`;
  return (
    <div className="flex gap-1.5 justify-end">
      {gastoAbierto(gasto) && !gasto.numeroFactura && puede('pagar') && (
        <button type="button" className={clase} aria-label={nombre('Registrar factura')} onClick={detener(() => onFactura(gasto))}>Registrar factura</button>
      )}
      {gasto.estadoPago === 'POR_APROBAR' && puede('aprobar') && (
        <button type="button" className={clase} disabled={ocupado} aria-label={nombre('Aprobar')} onClick={detener(() => acciones.aprobar.mutate({ id: gasto.id }))}>Aprobar</button>
      )}
      {gasto.estadoPago === 'APROBADA' && gasto.numeroFactura && puede('pagar') && (
        <button type="button" className={clase} disabled={ocupado} aria-label={nombre('Registrar pago')} onClick={detener(() => acciones.pagar.mutate({ id: gasto.id }))}>Registrar pago</button>
      )}
    </div>
  );
}

export function ModalFactura({ gasto, onCerrar, refrescar }) {
  const [numero, setNumero] = useState('');
  const [error, setError] = useState(null);
  const guardar = useMutation({
    mutationFn: () => api.post(`/costos/${gasto.id}/factura`, { numeroFactura: numero }).then((r) => r.data),
    onSuccess: (r) => { refrescar(r); onCerrar(); },
    onError: (e) => setError(mensajeError(e)),
  });
  return (
    <Modal abierto titulo="Registrar factura del proveedor" onCerrar={onCerrar}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); setError(null); guardar.mutate(); }}>
        <ErrorAviso error={error} />
        <p className="text-sm text-tg-muted">Gasto N.º {gasto.id} · {gasto.descripcion}</p>
        <div>
          <label className="etiqueta" htmlFor="factura-numero">Número de factura</label>
          <input id="factura-numero" className="campo" value={numero} maxLength={60} onChange={(e) => setNumero(e.target.value)} required autoFocus />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="boton-secundario" onClick={onCerrar}>Cancelar</button>
          <button className="boton" disabled={guardar.isPending}>Guardar factura</button>
        </div>
      </form>
    </Modal>
  );
}

export function ModalRegistrarGasto({ onCerrar, refrescar }) {
  const [form, setForm] = useState({ colaboradorId: '', descripcion: '', proyectoId: '', numeroFactura: '', fechaVencimiento: enDias(15), monto: '', moneda: 'GTQ' });
  const [error, setError] = useState(null);
  const { data: proveedores = [] } = useQuery({
    queryKey: ['colaboradores'],
    queryFn: () => api.get('/colaboradores').then((r) => r.data),
  });
  const { data: proyectos = [] } = useQuery({
    queryKey: ['proyectos', {}],
    queryFn: () => api.get('/proyectos').then((r) => r.data),
  });
  const crear = useMutation({
    mutationFn: () => api.post('/costos/gastos', form).then((r) => r.data),
    onSuccess: (r) => { refrescar(r); onCerrar(); },
    onError: (e) => setError(mensajeError(e)),
  });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const activos = proveedores.filter((p) => p.activo !== false)
    .sort((a, b) => (a.tipo === b.tipo ? a.nombre.localeCompare(b.nombre) : a.tipo === 'PROVEEDOR' ? -1 : 1));

  return (
    <Modal abierto titulo="Registrar gasto" onCerrar={onCerrar}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); setError(null); crear.mutate(); }}>
        <ErrorAviso error={error} />
        <div>
          <label className="etiqueta" htmlFor="gasto-proveedor">Proveedor</label>
          <select id="gasto-proveedor" className="campo" value={form.colaboradorId} onChange={set('colaboradorId')} required>
            <option value="">Elige un proveedor…</option>
            {activos.map((p) => <option key={p.id} value={p.id}>{p.nombre}{p.tipo === 'PROVEEDOR' ? '' : ' (equipo)'}</option>)}
          </select>
        </div>
        <div>
          <label className="etiqueta" htmlFor="gasto-concepto">Concepto</label>
          <input id="gasto-concepto" className="campo" value={form.descripcion} onChange={set('descripcion')} required />
        </div>
        <div>
          <label className="etiqueta" htmlFor="gasto-proyecto">Proyecto</label>
          <select id="gasto-proyecto" className="campo" value={form.proyectoId} onChange={set('proyectoId')}>
            <option value="">Gasto general (sin proyecto)</option>
            {proyectos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-[1fr_6rem] gap-3">
          <div>
            <label className="etiqueta" htmlFor="gasto-monto">Total (IVA incluido)</label>
            <input id="gasto-monto" type="number" step="0.01" min="0.01" className="campo" value={form.monto} onChange={set('monto')} required />
          </div>
          <div>
            <label className="etiqueta" htmlFor="gasto-moneda">Moneda</label>
            <select id="gasto-moneda" className="campo" value={form.moneda} onChange={set('moneda')}>
              <option value="GTQ">Q</option>
              <option value="USD">$</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="etiqueta" htmlFor="gasto-factura">Factura (si ya la tienes)</label>
            <input id="gasto-factura" className="campo" maxLength={60} value={form.numeroFactura} onChange={set('numeroFactura')} />
          </div>
          <div>
            <label className="etiqueta" htmlFor="gasto-vence">Vence</label>
            <input id="gasto-vence" type="date" className="campo" value={form.fechaVencimiento} onChange={set('fechaVencimiento')} required />
          </div>
        </div>
        <p className="text-xs text-tg-muted">Queda por aprobar. Si trae factura y no pasa el umbral de aprobación, se aprueba solo. Sin factura no se paga.</p>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="boton-secundario" onClick={onCerrar}>Cancelar</button>
          <button className="boton" disabled={crear.isPending}>Registrar gasto</button>
        </div>
      </form>
    </Modal>
  );
}
