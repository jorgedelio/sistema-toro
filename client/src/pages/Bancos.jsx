// Bancos y conciliación (TORO Backoffice, Fase 4): cuentas con su saldo,
// movimientos y su conciliación (regla a7), alertas de tesorería y el flujo
// de caja de 8 semanas. El server decide qué ve y qué puede hacer cada rol
// (el número de cuenta solo llega a quien tiene cobrar o config).
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Pencil, Trash2, Landmark } from 'lucide-react';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { dinero, fechaDia } from '../utils/formato';
import {
  Titulo, Panel, Modal, Tabla, Fila, Celda, Badge, Cargando, Vacio, ErrorAviso, Aviso, Segmentado, Confirmar,
} from '../components/ui/Basicos';
import { ModalFactura } from '../components/egresos/Gastos';

const ESTADOS = {
  NUEVO: { etiqueta: 'Nuevo', tono: 'info' },
  SUGERIDO: { etiqueta: 'Por confirmar', tono: 'warning' },
  CONCILIADO: { etiqueta: 'Conciliado', tono: 'success' },
  ALERTA: { etiqueta: 'Alerta', tono: 'danger' },
  SIN_COINCIDENCIA: { etiqueta: 'Sin coincidencia', tono: 'warning' },
};
const PENDIENTES = ['NUEVO', 'SUGERIDO', 'SIN_COINCIDENCIA'];
const hoyISO = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Guatemala' });

function useRefrescar() {
  const qc = useQueryClient();
  const toast = useToast();
  return (r) => {
    ['bancos', 'pendientes', 'alertas', 'costos', 'cuotas', 'config-finanzas'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
    if (r?.mensaje) toast(r.mensaje);
  };
}

/** Formulario con su mutación: guarda, refresca, cierra; el error queda en el modal. */
function useGuardar(fn, onCerrar) {
  const refrescar = useRefrescar();
  const [error, setError] = useState(null);
  const m = useMutation({
    mutationFn: fn,
    onSuccess: (r) => { refrescar(r); onCerrar(); },
    onError: (e) => setError(mensajeError(e)),
  });
  return { error, enviar: (e) => { e.preventDefault(); setError(null); m.mutate(); }, pendiente: m.isPending };
}

function Botones({ onCerrar, pendiente, texto = 'Guardar' }) {
  return (
    <div className="flex justify-end gap-2 pt-2">
      <button type="button" className="boton-secundario" onClick={onCerrar}>Cancelar</button>
      <button className="boton" disabled={pendiente}>{texto}</button>
    </div>
  );
}

function ModalCuenta({ cuenta, tipos, onCerrar }) {
  const [f, setF] = useState({
    nombre: cuenta?.nombre || '', banco: cuenta?.banco || '', tipo: cuenta?.tipo || 'Monetaria',
    numero: cuenta?.numero || '', aNombreDe: cuenta?.aNombreDe || '', moneda: cuenta?.moneda || 'GTQ', principal: !!cuenta?.principal,
  });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const { error, enviar, pendiente } = useGuardar(
    () => (cuenta ? api.patch(`/bancos/cuentas/${cuenta.id}`, f) : api.post('/bancos/cuentas', f)).then((r) => ({ mensaje: cuenta ? 'Cuenta actualizada' : 'Cuenta creada' })),
    onCerrar,
  );
  return (
    <Modal abierto titulo={cuenta ? 'Editar cuenta bancaria' : 'Nueva cuenta bancaria'} onCerrar={onCerrar}>
      <form className="space-y-3" onSubmit={enviar}>
        <ErrorAviso error={error} />
        <div className="grid grid-cols-2 gap-3">
          <div><label className="etiqueta" htmlFor="cta-nombre">Nombre</label><input id="cta-nombre" className="campo" value={f.nombre} maxLength={80} onChange={set('nombre')} required /></div>
          <div><label className="etiqueta" htmlFor="cta-banco">Banco</label><input id="cta-banco" className="campo" value={f.banco} maxLength={80} onChange={set('banco')} required /></div>
          <div>
            <label className="etiqueta" htmlFor="cta-tipo">Tipo</label>
            <select id="cta-tipo" className="campo" value={f.tipo} onChange={set('tipo')}>{tipos.map((t) => <option key={t}>{t}</option>)}</select>
          </div>
          <div>
            <label className="etiqueta" htmlFor="cta-moneda">Moneda</label>
            <select id="cta-moneda" className="campo" value={f.moneda} onChange={set('moneda')} disabled={!!cuenta}>
              <option value="GTQ">Quetzales</option><option value="USD">Dólares</option>
            </select>
          </div>
          <div><label className="etiqueta" htmlFor="cta-numero">Número de cuenta</label><input id="cta-numero" className="campo" value={f.numero} maxLength={40} onChange={set('numero')} autoComplete="off" /></div>
          <div><label className="etiqueta" htmlFor="cta-titular">A nombre de</label><input id="cta-titular" className="campo" value={f.aNombreDe} maxLength={120} onChange={set('aNombreDe')} /></div>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={f.principal} onChange={set('principal')} /> Principal: sus datos salen en la imagen de cobro
        </label>
        <Botones onCerrar={onCerrar} pendiente={pendiente} />
      </form>
    </Modal>
  );
}

function ModalSaldo({ cuenta, onCerrar }) {
  const [saldo, setSaldo] = useState(cuenta.saldoFecha ? Number(cuenta.saldo) : '');
  const { error, enviar, pendiente } = useGuardar(() => api.put(`/bancos/cuentas/${cuenta.id}/saldo`, { saldo }).then((r) => r.data), onCerrar);
  return (
    <Modal abierto titulo={`Saldo de ${cuenta.nombre}`} onCerrar={onCerrar}>
      <form className="space-y-3" onSubmit={enviar}>
        <ErrorAviso error={error} />
        <p className="text-sm text-tg-muted">El saldo que muestra hoy el banco. Desde aquí, cada movimiento que registres lo ajusta.</p>
        <div>
          <label className="etiqueta" htmlFor="saldo-monto">Saldo ({cuenta.moneda === 'USD' ? '$' : 'Q'})</label>
          <input id="saldo-monto" type="number" step="0.01" className="campo" value={saldo} onChange={(e) => setSaldo(e.target.value)} required autoFocus />
        </div>
        <Botones onCerrar={onCerrar} pendiente={pendiente} />
      </form>
    </Modal>
  );
}

function ModalMovimiento({ cuentas, onCerrar }) {
  const [f, setF] = useState({ cuentaId: cuentas[0]?.id || '', sentido: 'entra', monto: '', fecha: hoyISO(), descripcion: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const { error, enviar, pendiente } = useGuardar(() => api.post('/bancos/movimientos', {
    cuentaId: f.cuentaId, fecha: f.fecha, descripcion: f.descripcion, monto: (f.sentido === 'sale' ? -1 : 1) * Number(f.monto),
  }).then((r) => r.data), onCerrar);
  return (
    <Modal abierto titulo="Registrar movimiento del banco" onCerrar={onCerrar}>
      <form className="space-y-3" onSubmit={enviar}>
        <ErrorAviso error={error} />
        <Segmentado etiqueta="Sentido del movimiento" valor={f.sentido} onCambiar={(v) => setF({ ...f, sentido: v })}
          opciones={[{ valor: 'entra', etiqueta: 'Entra (depósito)' }, { valor: 'sale', etiqueta: 'Sale (pago)' }]} />
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="etiqueta" htmlFor="mov-cuenta">Cuenta</label>
            <select id="mov-cuenta" className="campo" value={f.cuentaId} onChange={set('cuentaId')} required>
              {cuentas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          </div>
          <div><label className="etiqueta" htmlFor="mov-fecha">Fecha</label><input id="mov-fecha" type="date" className="campo" value={f.fecha} onChange={set('fecha')} required /></div>
        </div>
        <div><label className="etiqueta" htmlFor="mov-monto">Monto</label><input id="mov-monto" type="number" step="0.01" min="0.01" className="campo" value={f.monto} onChange={set('monto')} required /></div>
        <div>
          <label className="etiqueta" htmlFor="mov-desc">Descripción (como sale en el banco)</label>
          <input id="mov-desc" className="campo" value={f.descripcion} maxLength={200} onChange={set('descripcion')} required />
        </div>
        <p className="text-xs text-tg-muted">Se concilia en el momento: un ingreso con el nombre del cliente y el monto exacto de una cuenta se cobra solo.</p>
        <Botones onCerrar={onCerrar} pendiente={pendiente} texto="Registrar" />
      </form>
    </Modal>
  );
}

function ModalConciliar({ mov, porCobrar, onCerrar }) {
  const opciones = mov.candidatas.length ? mov.candidatas : porCobrar.filter((c) => c.moneda === mov.cuenta.moneda && c.saldo >= Number(mov.monto));
  const [cuotaId, setCuotaId] = useState(mov.cuotaId || opciones[0]?.id || '');
  const { error, enviar, pendiente } = useGuardar(() => api.post(`/bancos/movimientos/${mov.id}/confirmar`, { cuotaId }).then((r) => r.data), onCerrar);
  return (
    <Modal abierto titulo="Conciliar ingreso" onCerrar={onCerrar}>
      <form className="space-y-3" onSubmit={enviar}>
        <ErrorAviso error={error} />
        <p className="text-sm">{dinero(mov.monto, mov.cuenta.moneda)} · {mov.descripcion}</p>
        {opciones.length === 0 ? <Aviso tono="warning">No hay cuentas por cobrar con saldo suficiente en esta moneda. Clasifícalo.</Aviso> : (
          <fieldset className="space-y-1.5">
            <legend className="etiqueta">{mov.candidatas.length ? 'Cuentas con el mismo monto' : 'Elige la cuenta por cobrar'}</legend>
            {opciones.map((c) => (
              <label key={c.id} className="flex items-start gap-2 text-sm">
                <input type="radio" name="cuota" className="mt-1" checked={Number(cuotaId) === c.id} onChange={() => setCuotaId(c.id)} />
                <span><strong>{c.cliente}</strong> · {c.concepto}<span className="block text-xs text-tg-muted">Cuenta N.º {c.id} · saldo {dinero(c.saldo, c.moneda)} · vence {fechaDia(c.fechaVencimiento)}</span></span>
              </label>
            ))}
          </fieldset>
        )}
        <Botones onCerrar={onCerrar} pendiente={pendiente || !opciones.length} texto="Cobrar y conciliar" />
      </form>
    </Modal>
  );
}

function ModalClasificar({ mov, onCerrar }) {
  const [nota, setNota] = useState('');
  const { error, enviar, pendiente } = useGuardar(() => api.post(`/bancos/movimientos/${mov.id}/clasificar`, { nota }).then((r) => r.data), onCerrar);
  const porDefecto = Number(mov.monto) < 0 ? 'Gasto bancario' : 'Otro ingreso';
  return (
    <Modal abierto titulo="Clasificar movimiento" onCerrar={onCerrar}>
      <form className="space-y-3" onSubmit={enviar}>
        <ErrorAviso error={error} />
        <p className="text-sm">{dinero(mov.monto, mov.cuenta.moneda)} · {mov.descripcion}</p>
        <div>
          <label className="etiqueta" htmlFor="clas-nota">Qué es</label>
          <input id="clas-nota" className="campo" value={nota} maxLength={80} onChange={(e) => setNota(e.target.value)} placeholder={porDefecto} autoFocus />
        </div>
        <Botones onCerrar={onCerrar} pendiente={pendiente} texto="Clasificar" />
      </form>
    </Modal>
  );
}

function Alertas({ alertas, movimientos, onFactura }) {
  const { puede } = useAuth();
  const refrescar = useRefrescar();
  const toast = useToast();
  const resolver = useMutation({
    mutationFn: (id) => api.post(`/bancos/alertas/${id}/resolver`).then((r) => r.data),
    onSuccess: refrescar,
    onError: (e) => toast(mensajeError(e), 'error'),
  });
  if (!alertas.length) return null;
  return (
    <Panel titulo="Alertas" subtitulo="Se quedan hasta que alguien las resuelve" className="mb-4">
      <ul className="divide-y divide-tg-line">
        {alertas.map((a) => {
          const gasto = movimientos.find((m) => m.id === a.movimientoId)?.costo;
          return (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <Badge tono={a.tipo === 'pago_sin_factura' ? 'warning' : 'danger'}>{a.tipo === 'flujo_bajo_minimo' ? 'Flujo' : a.tipo === 'pago_sin_factura' ? 'Falta factura' : 'Sin aprobación'}</Badge>
                <p className="mt-1 text-sm">{a.mensaje}</p>
                <p className="text-xs text-tg-muted">{fechaDia(a.fechaCreacion)}</p>
              </div>
              {a.tipo === 'pago_sin_factura'
                ? gasto && puede('pagar') && <button type="button" className="boton-secundario !py-1 !px-2 text-xs" onClick={() => onFactura(gasto)}>Registrar factura</button>
                : puede('aprobar') && (
                  <button type="button" className="boton !py-1 !px-2 text-xs" disabled={resolver.isPending} onClick={() => resolver.mutate(a.id)}>
                    {a.tipo === 'pago_sin_aprobacion' ? 'Aprobar y conciliar' : 'Marcar revisada'}
                  </button>
                )}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

function Flujo({ flujo }) {
  if (!flujo.conSaldoBancario) {
    return <Aviso tono="info" className="mb-4">Captura el saldo de al menos una cuenta para proyectar el flujo de caja de 8 semanas.</Aviso>;
  }
  return (
    <Panel titulo="Flujo de caja · 8 semanas" subtitulo={`Desde el saldo de los bancos. Mínimo de caja: ${dinero(flujo.minimo)}`} className="mb-4">
      <Tabla plana columnas={['Semana del', 'Entradas', 'Salidas', 'Saldo proyectado']}>
        {flujo.semanas.map((w) => (
          <Fila key={w.desde}>
            <Celda className="whitespace-nowrap">{fechaDia(w.desde)}</Celda>
            <Celda className="tabular-nums">{dinero(w.entradas)}</Celda>
            <Celda className="tabular-nums">{dinero(w.salidas)}</Celda>
            <Celda className="tabular-nums font-semibold">
              {dinero(w.saldo)}{w.saldo < flujo.minimo && <span className="ml-2"><Badge tono="danger">Bajo el mínimo</Badge></span>}
            </Celda>
          </Fila>
        ))}
      </Tabla>
    </Panel>
  );
}

function ConciliaCon({ m }) {
  if (m.cuota) return <span>Cuenta N.º {m.cuota.id}<span className="block text-xs text-tg-muted">{m.cuota.cliente}</span></span>;
  if (m.costo) return <span>Gasto N.º {m.costo.id}<span className="block text-xs text-tg-muted">{m.costo.colaborador?.nombre || m.costo.descripcion}</span></span>;
  if (m.clasificacion) return <span>{m.clasificacion}</span>;
  if (m.estado === 'SUGERIDO') return <span className="text-tg-muted">{m.candidatas.length} posibles</span>;
  return <span className="text-tg-muted">—</span>;
}

export default function Bancos() {
  const { puede } = useAuth();
  const refrescar = useRefrescar();
  const toast = useToast();
  const [modal, setModal] = useState(null); // { tipo, dato }
  const cerrar = () => setModal(null);
  const { data, isLoading, error } = useQuery({ queryKey: ['bancos'], queryFn: () => api.get('/bancos').then((r) => r.data) });
  const anular = useMutation({
    mutationFn: (id) => api.delete(`/bancos/movimientos/${id}`).then((r) => r.data),
    onSuccess: (r) => { refrescar(r); cerrar(); },
    onError: (e) => toast(mensajeError(e), 'error'),
  });

  if (isLoading) return <Cargando />;
  if (error) return <Aviso tono="danger">{mensajeError(error)}</Aviso>;
  const { cuentas, movimientos, alertas, flujo, porCobrar, tiposCuenta } = data;
  const clase = 'boton-secundario !py-1 !px-2 text-xs whitespace-nowrap';

  return (
    <div>
      <Titulo
        descripcion={<>Saldo en bancos: <strong className="text-tg-ink">{dinero(flujo.banco)}</strong>. Cada movimiento ajusta el saldo de su cuenta y se concilia con las cuentas por cobrar y por pagar.</>}
        accion={(
          <div className="flex gap-2">
            {puede('config') && <button className="boton-secundario" onClick={() => setModal({ tipo: 'cuenta' })}><Plus aria-hidden="true" /> Nueva cuenta</button>}
            {puede('pagar') && cuentas.length > 0 && <button className="boton" onClick={() => setModal({ tipo: 'movimiento' })}><Plus aria-hidden="true" /> Registrar movimiento</button>}
          </div>
        )}
      >
        Bancos y conciliación
      </Titulo>

      <Alertas alertas={alertas} movimientos={movimientos} onFactura={(g) => setModal({ tipo: 'factura', dato: g })} />

      {cuentas.length === 0 ? <Vacio>Aún no hay cuentas bancarias.</Vacio> : (
        <div className="grid gap-3 mb-4 sm:grid-cols-2 xl:grid-cols-3">
          {cuentas.map((c) => (
            <article key={c.id} className="tarjeta p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="!text-base !font-semibold !leading-snug !tracking-normal flex items-center gap-2"><Landmark className="w-4 h-4 shrink-0" aria-hidden="true" />{c.nombre}</h2>
                  <p className="text-xs text-tg-muted">
                    {c.banco} · {c.tipo}{c.moneda === 'USD' ? ' · dólares' : ''}
                    {c.numero ? ` · ${c.numero}` : c.numeroOculto ? ' · número oculto' : ''}
                  </p>
                </div>
                {c.principal && <Badge tono="accent">Principal</Badge>}
              </div>
              <p className="mt-3 text-2xl font-bold tabular-nums">{c.saldoFecha ? dinero(c.saldo, c.moneda) : '—'}</p>
              <p className="text-xs text-tg-muted">{c.saldoFecha ? `Saldo capturado el ${fechaDia(c.saldoFecha)}, más los movimientos` : 'Saldo sin capturar'}</p>
              {puede('config') && (
                <div className="mt-3 flex gap-2">
                  <button type="button" className={clase} onClick={() => setModal({ tipo: 'saldo', dato: c })}>Actualizar saldo</button>
                  <button type="button" className="tg-icono-boton" aria-label={`Editar ${c.nombre}`} title="Editar" onClick={() => setModal({ tipo: 'cuenta', dato: c })}>
                    <Pencil className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      <Flujo flujo={flujo} />

      <Panel titulo="Movimientos" subtitulo="Los más recientes primero">
        {movimientos.length === 0 ? <Vacio>Aún no hay movimientos.</Vacio> : (
          <Tabla plana columnas={['Fecha', 'Descripción', 'Monto', 'Estado', 'Concilia con', '']}>
            {movimientos.map((m) => {
              const ingreso = Number(m.monto) > 0;
              const porConciliar = ['SUGERIDO', 'SIN_COINCIDENCIA'].includes(m.estado);
              return (
                <Fila key={m.id}>
                  <Celda className="whitespace-nowrap">{fechaDia(m.fecha)}</Celda>
                  <Celda className="min-w-[180px]">{m.descripcion}<span className="block text-xs text-tg-muted">N.º {m.id} · {m.cuenta.nombre}</span></Celda>
                  <Celda className={`tabular-nums whitespace-nowrap ${ingreso ? '' : 'text-tg-muted'}`}>{ingreso ? '+' : '−'}{dinero(Math.abs(Number(m.monto)), m.cuenta.moneda)}</Celda>
                  <Celda><Badge tono={ESTADOS[m.estado].tono}>{ESTADOS[m.estado].etiqueta}</Badge></Celda>
                  <Celda className="whitespace-nowrap">{<ConciliaCon m={m} />}</Celda>
                  <Celda>
                    <div className="flex gap-1.5 justify-end">
                      {porConciliar && ingreso && puede('cobrar') && <button type="button" className={clase} onClick={() => setModal({ tipo: 'conciliar', dato: m })}>Conciliar</button>}
                      {porConciliar && puede('pagar') && <button type="button" className={clase} onClick={() => setModal({ tipo: 'clasificar', dato: m })}>Clasificar</button>}
                      {PENDIENTES.includes(m.estado) && puede('pagar') && (
                        <button type="button" className="tg-icono-boton" aria-label={`Anular movimiento N.º ${m.id}`} title="Anular" onClick={() => setModal({ tipo: 'anular', dato: m })}>
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </Celda>
                </Fila>
              );
            })}
          </Tabla>
        )}
      </Panel>

      {modal?.tipo === 'cuenta' && <ModalCuenta cuenta={modal.dato} tipos={tiposCuenta} onCerrar={cerrar} />}
      {modal?.tipo === 'saldo' && <ModalSaldo cuenta={modal.dato} onCerrar={cerrar} />}
      {modal?.tipo === 'movimiento' && <ModalMovimiento cuentas={cuentas} onCerrar={cerrar} />}
      {modal?.tipo === 'conciliar' && <ModalConciliar mov={modal.dato} porCobrar={porCobrar} onCerrar={cerrar} />}
      {modal?.tipo === 'clasificar' && <ModalClasificar mov={modal.dato} onCerrar={cerrar} />}
      {modal?.tipo === 'factura' && <ModalFactura gasto={modal.dato} onCerrar={cerrar} refrescar={refrescar} />}
      <Confirmar
        abierto={modal?.tipo === 'anular'}
        mensaje={modal?.tipo === 'anular' ? `Anular el movimiento N.º ${modal.dato.id} (${modal.dato.descripcion}). Su monto se descuenta del saldo de la cuenta.` : ''}
        onCerrar={cerrar}
        onConfirmar={() => anular.mutate(modal.dato.id)}
        pendiente={anular.isPending}
      />
    </div>
  );
}
