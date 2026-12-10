// Gastos fijos (TORO Backoffice, Fase 3B): renta, suscripciones y servicios.
// Cada mes el ciclo genera su cuenta por pagar ya aprobada (regla a10); sin
// monto no se genera. Crear y editar es configuración financiera (`config`).
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Pencil } from 'lucide-react';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { dinero, fechaDia } from '../utils/formato';
import { Titulo, Modal, Tabla, Fila, Celda, Badge, Cargando, Vacio, ErrorAviso, Aviso, Interruptor, Confirmar } from '../components/ui/Basicos';
import { EstadoGasto } from '../components/egresos/Gastos';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const nombreMes = (mes) => (mes ? `${MESES[Number(mes.slice(5)) - 1]} ${mes.slice(0, 4)}` : '');
const VACIO = { nombre: '', proveedorId: '', monto: '', moneda: 'GTQ', diaPago: '', conFactura: true, nota: '' };

function invalidar(qc) {
  ['gastos-fijos', 'pendientes', 'colaboradores', 'costos'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
}

function EditarFijo({ fijo, onCerrar, onEliminar }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [form, setForm] = useState(fijo?.id
    ? { nombre: fijo.nombre, proveedorId: fijo.proveedorId || '', monto: Number(fijo.monto) || '', moneda: fijo.moneda, diaPago: fijo.diaPago || '', conFactura: fijo.conFactura, nota: fijo.nota || '' }
    : VACIO);
  const [error, setError] = useState(null);
  const { data: proveedores = [] } = useQuery({
    queryKey: ['colaboradores', 'PROVEEDOR'],
    queryFn: () => api.get('/colaboradores', { params: { tipo: 'PROVEEDOR' } }).then((r) => r.data),
  });
  const guardar = useMutation({
    mutationFn: () => (fijo?.id ? api.patch(`/gastos-fijos/${fijo.id}`, form) : api.post('/gastos-fijos', form)).then((r) => r.data),
    onSuccess: () => { invalidar(qc); toast(fijo?.id ? 'Gasto fijo actualizado' : 'Gasto fijo creado'); onCerrar(); },
    onError: (e) => setError(mensajeError(e)),
  });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  return (
    <Modal abierto titulo={fijo?.id ? 'Editar gasto fijo' : 'Nuevo gasto fijo'} onCerrar={onCerrar}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); setError(null); guardar.mutate(); }}>
        <ErrorAviso error={error} />
        <div>
          <label className="etiqueta" htmlFor="fijo-nombre">Nombre</label>
          <input id="fijo-nombre" className="campo" value={form.nombre} maxLength={120} onChange={set('nombre')} required />
        </div>
        <div>
          <label className="etiqueta" htmlFor="fijo-proveedor">Proveedor</label>
          <select id="fijo-proveedor" className="campo" value={form.proveedorId} onChange={set('proveedorId')}>
            <option value="">{fijo?.id ? 'Sin proveedor' : 'Crear uno con el mismo nombre'}</option>
            {proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-[1fr_6rem_7rem] gap-3">
          <div>
            <label className="etiqueta" htmlFor="fijo-monto">Monto mensual</label>
            <input id="fijo-monto" type="number" step="0.01" min="0" className="campo" value={form.monto} onChange={set('monto')} placeholder="Falta monto" />
          </div>
          <div>
            <label className="etiqueta" htmlFor="fijo-moneda">Moneda</label>
            <select id="fijo-moneda" className="campo" value={form.moneda} onChange={set('moneda')}>
              <option value="GTQ">Q</option>
              <option value="USD">$</option>
            </select>
          </div>
          <div>
            <label className="etiqueta" htmlFor="fijo-dia">Día de pago</label>
            <input id="fijo-dia" type="number" min="1" max="31" step="1" className="campo" value={form.diaPago} onChange={set('diaPago')} placeholder="Sin fecha" />
          </div>
        </div>
        <p className="text-xs text-tg-muted">La cuenta del mes se genera el día 1 ya aprobada y vence el día de pago (si pasa del 28, el 28; sin día, el 1). Los dólares se convierten con el tipo de cambio de ese día.</p>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.conFactura} onChange={set('conFactura')} /> Trae factura (crédito fiscal)
        </label>
        <div>
          <label className="etiqueta" htmlFor="fijo-nota">Nota</label>
          <input id="fijo-nota" className="campo" value={form.nota} maxLength={300} onChange={set('nota')} />
        </div>
        <div className="flex justify-between gap-2 pt-2">
          {fijo?.id ? <button type="button" className="tg-boton-texto" data-tono="danger" onClick={() => onEliminar(fijo)}>Eliminar</button> : <span />}
          <div className="flex gap-2">
            <button type="button" className="boton-secundario" onClick={onCerrar}>Cancelar</button>
            <button className="boton" disabled={guardar.isPending}>Guardar</button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

export default function GastosFijos() {
  const qc = useQueryClient();
  const toast = useToast();
  const { puede } = useAuth();
  const [editando, setEditando] = useState(null);
  const [eliminando, setEliminando] = useState(null);
  const { data, isLoading, error } = useQuery({ queryKey: ['gastos-fijos'], queryFn: () => api.get('/gastos-fijos').then((r) => r.data) });

  const cambiar = useMutation({
    mutationFn: ({ id, activo }) => api.patch(`/gastos-fijos/${id}`, { activo }).then((r) => r.data),
    onSuccess: (f) => { invalidar(qc); toast(f.activo ? 'Gasto fijo activado' : 'Gasto fijo desactivado: ya no genera cuentas'); },
    onError: (e) => toast(mensajeError(e), 'error'),
  });
  const borrar = useMutation({
    mutationFn: (id) => api.delete(`/gastos-fijos/${id}`),
    onSuccess: () => { invalidar(qc); setEliminando(null); setEditando(null); toast('Gasto fijo enviado a la papelera'); },
    onError: (e) => toast(mensajeError(e), 'error'),
  });

  if (isLoading) return <Cargando />;
  if (error) return <Aviso tono="danger">{mensajeError(error)}</Aviso>;
  const config = puede('config');

  return (
    <div>
      <Titulo
        descripcion={<>Cada mes generan su cuenta por pagar, ya aprobada. Total mensual: <strong className="text-tg-ink">{dinero(data.totalMensual)}</strong>{data.fijos.some((f) => f.moneda === 'USD') && <> (dólares a {Number(data.tipoCambio).toFixed(2)})</>}.</>}
        accion={config && <button className="boton" onClick={() => setEditando(VACIO)}><Plus aria-hidden="true" /> Nuevo gasto fijo</button>}
      >
        Gastos fijos
      </Titulo>

      {data.fijos.length === 0 ? <Vacio>Aún no hay gastos fijos.</Vacio> : (
        <Tabla columnas={['Gasto fijo', 'Proveedor', 'Día de pago', 'Monto mensual', `Cuenta de ${nombreMes(data.mes)}`, 'Activo', '']}>
          {data.fijos.map((f) => (
            <Fila key={f.id}>
              <Celda className="min-w-[160px]">
                <span className="font-semibold">{f.nombre}</span>
                {!f.conFactura && <span className="ml-1.5"><Badge>Sin factura</Badge></span>}
                {f.nota && <span className="block text-xs text-tg-muted">{f.nota}</span>}
              </Celda>
              <Celda>{f.proveedor?.nombre || '—'}</Celda>
              <Celda className="whitespace-nowrap">{f.diaPago ? `Día ${f.diaPago}${f.diaPago > 28 ? ' (vence el 28)' : ''}` : <span className="text-tg-muted">Sin fecha (día 1)</span>}</Celda>
              <Celda className="whitespace-nowrap tabular-nums">
                {Number(f.monto) > 0
                  ? <>{dinero(f.monto, f.moneda)}{f.moneda === 'USD' && <span className="block text-xs text-tg-muted">≈ {dinero(f.montoGTQ)}</span>}</>
                  : <Badge tono="danger">Falta monto</Badge>}
              </Celda>
              <Celda className="whitespace-nowrap">
                {f.cuentaDelMes
                  ? <Link to="/costos" className="inline-flex items-center gap-2 hover:underline"><EstadoGasto gasto={f.cuentaDelMes} /> vence {fechaDia(f.cuentaDelMes.fechaVencimiento)}</Link>
                  : <span className="text-tg-muted">{f.activo && Number(f.monto) > 0 ? 'Se genera con el ciclo' : '—'}</span>}
              </Celda>
              <Celda>
                <Interruptor activo={f.activo} nombre={f.nombre} etiquetas={['Activo', 'Inactivo']}
                  deshabilitado={!config || cambiar.isPending}
                  titulo={config ? (f.activo ? 'Desactivar: deja de generar cuentas' : 'Activar') : 'Solo con permiso de configuración'}
                  onCambiar={(v) => cambiar.mutate({ id: f.id, activo: v })} />
              </Celda>
              <Celda>
                {config && (
                  <button type="button" className="tg-icono-boton" aria-label={`Editar ${f.nombre}`} title="Editar" onClick={() => setEditando(f)}>
                    <Pencil className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </Celda>
            </Fila>
          ))}
        </Tabla>
      )}

      {editando && <EditarFijo fijo={editando.id ? editando : null} onCerrar={() => setEditando(null)} onEliminar={setEliminando} />}
      <Confirmar
        abierto={!!eliminando}
        mensaje={eliminando ? `«${eliminando.nombre}» pasa a la papelera y deja de generar cuentas. Las que ya generó se quedan.` : ''}
        onCerrar={() => setEliminando(null)}
        onConfirmar={() => borrar.mutate(eliminando.id)}
        pendiente={borrar.isPending}
      />
    </div>
  );
}
