import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { usePersistedState } from '../hooks/usePersistedState';
import { dinero, fechaDia } from '../utils/formato';
import { FileText, Plus, Receipt, HandCoins, Image as IconoImagen } from 'lucide-react';
import { Titulo, Modal, Campo, Tabla, Fila, Celda, Cargando, Vacio, ErrorAviso, BotonesFila, CalcDropdown, CALCULOS, Segmentado, Badge } from '../components/ui/Basicos';
import KpiCard from '../components/ui/KpiCard';
import ModalCobro from '../components/cobro/ModalCobro';
import ModalEditarFactura from '../components/ModalEditarFactura';
import EstadoDropdown from '../components/EstadoDropdown';

// Filtro Año + Mes (idéntico al Dashboard), aplicado sobre fecha_pago.
const MESES_LARGOS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const ANIO_ACTUAL = new Date().getFullYear();
const MES_ACTUAL = String(new Date().getMonth()); // '0'..'11'
const ANIOS = [...new Set([2024, 2025, 2026, 2027, ANIO_ACTUAL])].sort((a, b) => a - b);

// Opciones del selector "Filtrar por fecha". El valor mapea al campo de la cuota
// sobre el que se aplican los filtros de Año/Mes.
const CAMPOS_FECHA = [
  ['fecha_envio', 'Fecha de envío', 'fechaEnvio'],
  ['fecha_vencimiento', 'Fecha de vencimiento', 'fechaVencimiento'],
  ['fecha_pago', 'Fecha de pago', 'fechaPago'],
];
const PROP_FECHA = Object.fromEntries(CAMPOS_FECHA.map(([v, , prop]) => [v, prop]));

// Convierte un monto a GTQ para la barra de resumen (mezcla de monedas)
const aGTQ = (monto, moneda, tipoCambio) => (moneda === 'USD' ? Number(monto || 0) * tipoCambio : Number(monto || 0));

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

// Segmento de ruta en /api/facturas: la factura es 'archivo', el comprobante 'comprobante'
const segmento = (tipo) => (tipo === 'factura' ? 'archivo' : 'comprobante');

// Abre la vista previa de un archivo (PDF/imagen) en una nueva pestaña
const verArchivo = async (cuotaId, tipo, idx = 0) => {
  const res = await api.get(`/facturas/${cuotaId}/${segmento(tipo)}/${idx}`, { responseType: 'blob' });
  window.open(URL.createObjectURL(res.data), '_blank');
};

export default function Facturas() {
  const qc = useQueryClient();
  const { puedeEditar, puede } = useAuth();
  const [cobrando, setCobrando] = useState(null);
  const [errorEstado, setErrorEstado] = useState(null);
  const [vista, setVista] = usePersistedState('facturas.vista', 'TODAS');
  const [tipoFiltro, setTipoFiltro] = usePersistedState('facturas.tipo', 'TODOS'); // TODOS | PROYECTO | RECURRENTE (solo activos)
  const [proyectoId, setProyectoId] = usePersistedState('facturas.proyecto', '');
  // Campo de fecha a filtrar. Persistido en localStorage (no sessionStorage) para
  // recordar la preferencia entre sesiones. fecha_envio | fecha_vencimiento | fecha_pago
  const [campoFecha, setCampoFecha] = useState(() => localStorage.getItem('facturas.campoFecha') || 'fecha_pago');
  useEffect(() => { localStorage.setItem('facturas.campoFecha', campoFecha); }, [campoFecha]);
  const [anio, setAnio] = usePersistedState('facturas.anio', String(ANIO_ACTUAL));
  const [mes, setMes] = usePersistedState('facturas.mes', MES_ACTUAL); // '' = todo el año; '0'..'11'
  const [calculo, setCalculo] = usePersistedState('facturas.calculo', 'SUMA');
  const [editando, setEditando] = useState(null);
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState(null);

  // Filtro de servidor: proyecto. El filtro por fecha (fecha_pago) se aplica en
  // cliente con los selectores de Año/Mes.
  const params = {};
  if (proyectoId) params.proyectoId = proyectoId;

  const { data: cuotas, isLoading } = useQuery({
    queryKey: ['cuotas', params],
    queryFn: () => api.get('/cuotas', { params }).then((r) => r.data),
  });
  const { data: proyectos = [] } = useQuery({
    queryKey: ['proyectos'],
    queryFn: () => api.get('/proyectos').then((r) => r.data),
  });
  const { data: config } = useQuery({
    queryKey: ['config'],
    queryFn: () => api.get('/config').then((r) => r.data),
  });
  const tipoCambio = Number(config?.tipoCambio) || 7.8;

  const recargar = () => {
    qc.invalidateQueries({ queryKey: ['cuotas'] });
    qc.invalidateQueries({ queryKey: ['pendientes'] });
    qc.invalidateQueries({ queryKey: ['clientes-pagos'] });
    qc.invalidateQueries({ queryKey: ['clientes-en-pausa'] });
  };

  const crear = useMutation({
    mutationFn: (c) => api.post('/cuotas', c),
    onSuccess: () => { recargar(); setCreando(false); setError(null); },
    onError: (err) => setError(mensajeError(err)),
  });
  const cambiarEstado = useMutation({
    mutationFn: ({ id, estado }) => api.patch(`/cuotas/${id}/estado`, { estado }),
    onSuccess: () => { setErrorEstado(null); recargar(); },
    onError: (err) => setErrorEstado(mensajeError(err)),
  });

  if (isLoading) return <Cargando />;

  // Filtro por la fecha elegida (envío/vencimiento/pago) según Año/Mes. Las facturas
  // sin esa fecha solo pasan cuando es "Todo el año"; quedan excluidas al elegir un mes.
  const propFecha = PROP_FECHA[campoFecha] || 'fechaPago';
  const pasaFecha = (c) => {
    const f = c[propFecha];
    if (!f) return mes === '';
    const str = typeof f === 'string' ? f : new Date(f).toISOString();
    const [anioF, mesF] = str.slice(0, 7).split('-').map(Number);
    return anioF === Number(anio) && (mes === '' || mesF - 1 === Number(mes));
  };
  // Filtros en cliente: estado derivado + tipo de proyecto (solo proyectos ACTIVOS) + fecha de pago
  const porTipo = (c) => tipoFiltro === 'TODOS' || (c.proyecto.estado === 'ACTIVO' && c.proyecto.tipo === tipoFiltro);
  const filtradas = cuotas.filter((c) => (vista === 'TODAS' || c.estadoDerivado === vista) && porTipo(c) && pasaFecha(c));
  const resumen = ['PENDIENTE', 'ENVIADA', 'VENCIDA', 'PAGADA'].map((e) => ({
    estado: e,
    cantidad: cuotas.filter((c) => c.estadoDerivado === e && porTipo(c) && pasaFecha(c)).length,
  }));
  const limpiarFiltros = () => { setProyectoId(''); setCampoFecha('fecha_pago'); setAnio(String(ANIO_ACTUAL)); setMes(MES_ACTUAL); setVista('TODAS'); setTipoFiltro('TODOS'); };
  const hayFiltros = proyectoId || vista !== 'TODAS' || tipoFiltro !== 'TODOS' || campoFecha !== 'fecha_pago' || String(anio) !== String(ANIO_ACTUAL) || String(mes) !== MES_ACTUAL;

  const valorResumen = CALCULOS[calculo].fn(filtradas.map((c) => aGTQ(c.monto, c.moneda, tipoCambio)));

  // Cifras del Backoffice sobre todas las cuentas (no dependen de los filtros):
  // por cobrar = Σ saldos abiertos; vencido = Σ saldos vencidos; cobrado del
  // mes = Σ cobros con fecha en el mes en curso. Todo consolidado a GTQ.
  const enGTQ = (n, c) => aGTQ(Number(n) || 0, c.moneda, tipoCambio);
  const porCobrar = cuotas.reduce((t, c) => t + enGTQ(c.saldo, c), 0);
  const vencido = cuotas.filter((c) => c.estadoDerivado === 'VENCIDA').reduce((t, c) => t + enGTQ(c.saldo, c), 0);
  const mesClave = new Date().toISOString().slice(0, 7);
  const cobradoMes = cuotas.reduce((t, c) => t + (c.cobros || [])
    .filter((k) => new Date(new Date(k.fecha).getTime() - 6 * 3600000).toISOString().slice(0, 7) === mesClave)
    .reduce((u, k) => u + enGTQ(k.monto, c), 0), 0);
  const nombreMes = MESES_LARGOS[new Date().getMonth()].toLowerCase();

  return (
    <div>
      <Titulo
        descripcion="Lo que deben los clientes: cobros parciales, IVA, factura emitida y archivos."
        accion={(
          <div className="flex flex-wrap gap-2">
            {puede('cobrar') && <Link className="boton-secundario" to="/cobranza"><IconoImagen aria-hidden="true" /> Imágenes de cobro</Link>}
            {puede('crear') && <button className="boton" onClick={() => { setError(null); setCreando(true); }}><Plus aria-hidden="true" /> Nueva cuenta</button>}
          </div>
        )}
      >
        Cuentas por cobrar
      </Titulo>

      <div className="grid gap-3 sm:grid-cols-3 mb-4">
        <KpiCard titulo="Por cobrar" valor={dinero(porCobrar, 'GTQ')} sub={plural(cuotas.filter((c) => Number(c.saldo) > 0).length, 'cuenta abierta', 'cuentas abiertas')} />
        <KpiCard titulo="Vencido" valor={dinero(vencido, 'GTQ')} tono={vencido > 0 ? 'naranja' : undefined} sub={plural(cuotas.filter((c) => c.estadoDerivado === 'VENCIDA').length, 'cuenta', 'cuentas')} />
        <KpiCard titulo={`Cobrado en ${nombreMes}`} valor={dinero(cobradoMes, 'GTQ')} sub="Incluye cobros parciales" />
      </div>
      <ErrorAviso error={errorEstado} />

      {/* Filtros: estado (con conteo), tipo de proyecto, proyecto y período */}
      <div className="mb-3">
        <Segmentado
          etiqueta="Estado de la factura"
          valor={vista}
          onCambiar={setVista}
          opciones={['TODAS', 'PENDIENTE', 'ENVIADA', 'VENCIDA', 'PAGADA'].map((v) => ({
            valor: v,
            etiqueta: v === 'TODAS' ? 'Todas' : (
              <>{v.charAt(0) + v.slice(1).toLowerCase()}<span className="tg-cuenta">{resumen.find((r) => r.estado === v).cantidad}</span></>
            ),
          }))}
        />
      </div>

      <div className="tg-filtros">
        <div>
          <span className="etiqueta">Tipo (proyectos activos)</span>
          <Segmentado
            etiqueta="Tipo de proyecto"
            valor={tipoFiltro}
            onCambiar={setTipoFiltro}
            opciones={[{ valor: 'TODOS', etiqueta: 'Todos' }, { valor: 'PROYECTO', etiqueta: 'Proyecto' }, { valor: 'RECURRENTE', etiqueta: 'Recurrente' }]}
          />
        </div>
        <div>
          <label className="etiqueta" htmlFor="facturas-proyecto">Proyecto</label>
          <select id="facturas-proyecto" className="campo !w-auto" value={proyectoId} onChange={(e) => setProyectoId(e.target.value)}>
            <option value="">Todos los proyectos</option>
            {proyectos.map((p) => <option key={p.id} value={p.id}>{p.nombre} — {p.cliente.nombre}</option>)}
          </select>
        </div>
        <div>
          <label className="etiqueta" htmlFor="facturas-campo">Filtrar por fecha</label>
          <select id="facturas-campo" className="campo !w-auto text-sm" value={campoFecha} onChange={(e) => setCampoFecha(e.target.value)}>
            {CAMPOS_FECHA.map(([v, nombre]) => <option key={v} value={v}>{nombre}</option>)}
          </select>
        </div>
        <div>
          <label className="etiqueta" htmlFor="facturas-anio">Año</label>
          <select id="facturas-anio" className="campo !w-auto text-sm" value={anio} onChange={(e) => setAnio(e.target.value)}>
            {ANIOS.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        <div>
          <label className="etiqueta" htmlFor="facturas-mes">Mes</label>
          <select id="facturas-mes" className="campo !w-auto text-sm" value={mes} onChange={(e) => setMes(e.target.value)}>
            <option value="">Todo el año</option>
            {MESES_LARGOS.map((nombre, i) => <option key={i} value={i}>{nombre}</option>)}
          </select>
        </div>
        {hayFiltros && <button className="boton-secundario" onClick={limpiarFiltros}>Limpiar filtros</button>}
      </div>

      {filtradas.length === 0 ? <Vacio>No hay facturas con estos filtros.</Vacio> : (
        <Tabla
          columnas={['Fecha envío', 'Fecha pago', 'Proyecto', 'Descripción', 'Monto', 'Archivos', 'Estado', '']}
          pie={(
            <tr>
              <td colSpan={4} className="px-4 py-2.5 text-right text-tg-muted whitespace-nowrap">
                {filtradas.length} {filtradas.length === 1 ? 'factura' : 'facturas'}
              </td>
              <td className="px-4 py-2.5">
                <CalcDropdown calculo={calculo} setCalculo={setCalculo} valor={dinero(valorResumen, 'GTQ')} />
              </td>
              <td colSpan={3} />
            </tr>
          )}
        >
          {filtradas.map((c) => (
            <Fila key={c.id}>
              <Celda className="whitespace-nowrap">{fechaDia(c.fechaEnvio)}</Celda>
              <Celda className="whitespace-nowrap">{fechaDia(c.fechaPago)}</Celda>
              {/* Proyecto con el cliente debajo: menos columnas, filas de una línea */}
              <Celda className="min-w-[200px]">
                <Link className="tg-enlace" to={`/proyectos/${c.proyectoId}`}>{c.proyecto.nombre}</Link>
                <div className="text-xs text-tg-muted mt-0.5">{c.proyecto.cliente.nombre}</div>
              </Celda>
              <Celda>
                <div>{c.descripcion || `Cuota ${c.numero}`}</div>
                <div className="flex flex-wrap gap-1 mt-1 empty:hidden">
                  {c.abonada && <Badge tono="info">Abonada</Badge>}
                  {c.masIva && <Badge>+ IVA</Badge>}
                  {c.sinFactura && <Badge>Sin factura</Badge>}
                  {c.facturaEmitida && <Badge tono="success">FEL emitida</Badge>}
                  {c.reembolso && <Badge>Reembolso</Badge>}
                </div>
              </Celda>
              {/* Monto con el saldo debajo cuando hay cobros parciales */}
              <Celda className="whitespace-nowrap">
                <div className="font-semibold">{dinero(c.monto, c.moneda)}</div>
                {c.abonada && <div className="text-xs text-tg-muted">saldo {dinero(c.saldo, c.moneda)}</div>}
              </Celda>
              <Celda className="whitespace-nowrap">
                <div className="flex items-center gap-0.5">
                  <button type="button" className="tg-icono-boton chico disabled:opacity-30 disabled:pointer-events-none"
                    title={c.tieneFactura ? 'Ver factura PDF' : 'Sin factura'} aria-label={c.tieneFactura ? 'Ver factura PDF' : 'Sin factura'}
                    disabled={!c.tieneFactura} onClick={() => verArchivo(c.id, 'factura')}><FileText /></button>
                  <button type="button" className="tg-icono-boton chico disabled:opacity-30 disabled:pointer-events-none"
                    title={c.tieneComprobante ? 'Ver comprobante de pago' : 'Sin comprobante'} aria-label={c.tieneComprobante ? 'Ver comprobante de pago' : 'Sin comprobante'}
                    disabled={!c.tieneComprobante} onClick={() => verArchivo(c.id, 'comprobante')}><Receipt /></button>
                </div>
              </Celda>
              <Celda>
                <EstadoDropdown
                  estado={c.estadoDerivado}
                  editable={puedeEditar}
                  onCambiar={(estado) => cambiarEstado.mutate({ id: c.id, estado })}
                />
              </Celda>
              <Celda>
                <div className="flex items-center gap-0.5">
                  {puede('cobrar') && Number(c.saldo) > 0 && (
                    <button type="button" className="tg-icono-boton chico" title="Registrar cobro" aria-label={`Registrar cobro de la cuenta ${c.id}`} onClick={() => setCobrando(c)}><HandCoins /></button>
                  )}
                  {puedeEditar && <BotonesFila onEditar={() => { setError(null); setEditando(c); }} />}
                </div>
              </Celda>
            </Fila>
          ))}
        </Tabla>
      )}

      {editando && (
        <ModalEditarFactura
          factura={editando}
          onClose={() => setEditando(null)}
          onGuardado={recargar}
        />
      )}

      {cobrando && <ModalCobro cuenta={cobrando} onCerrar={() => setCobrando(null)} />}

      {creando && (
        <NuevaFactura
          proyectos={proyectos}
          onCerrar={() => setCreando(false)}
          onCrear={(c) => crear.mutate(c)}
          guardando={crear.isPending}
          error={error}
        />
      )}
    </div>
  );
}

// Modal para crear una factura/cuota manual
function NuevaFactura({ proyectos, onCerrar, onCrear, guardando, error }) {
  const [form, setForm] = useState({ proyectoId: '', descripcion: '', monto: '', moneda: 'GTQ', fechaVencimiento: '', masIva: false, reembolso: false });
  const elegirProyecto = (id) => {
    const p = proyectos.find((x) => x.id === Number(id));
    setForm({ ...form, proyectoId: id, moneda: p?.moneda || 'GTQ' });
  };
  return (
    <Modal abierto titulo="Nueva cuenta por cobrar" onCerrar={onCerrar}>
      <form onSubmit={(e) => { e.preventDefault(); onCrear({ ...form, proyectoId: Number(form.proyectoId), fechaVencimiento: form.fechaVencimiento || undefined }); }} className="space-y-3">
        <ErrorAviso error={error} />
        <Campo etiqueta="Proyecto">
          <select className="campo" value={form.proyectoId} onChange={(e) => elegirProyecto(e.target.value)} required>
            <option value="">— Elegir proyecto —</option>
            {proyectos.map((p) => <option key={p.id} value={p.id}>{p.nombre} — {p.cliente.nombre}</option>)}
          </select>
        </Campo>
        <Campo etiqueta="Descripción">
          <input className="campo" value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} placeholder="Ej. Anticipo 50%" />
        </Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo etiqueta={form.masIva ? 'Monto sin IVA' : 'Monto'}>
            <input type="number" step="0.01" min="0" className="campo" value={form.monto} onChange={(e) => setForm({ ...form, monto: e.target.value })} required />
          </Campo>
          <Campo etiqueta="Moneda">
            <select className="campo" value={form.moneda} onChange={(e) => setForm({ ...form, moneda: e.target.value })}>
              <option value="GTQ">GTQ</option>
              <option value="USD">USD</option>
            </select>
          </Campo>
          <Campo etiqueta="Fecha de vencimiento">
            <input type="date" className="campo" value={form.fechaVencimiento} onChange={(e) => setForm({ ...form, fechaVencimiento: e.target.value })} />
            <span className="text-xs text-tg-muted">Vacío: según los días de crédito del cliente.</span>
          </Campo>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={form.masIva} onChange={(e) => setForm({ ...form, masIva: e.target.checked })} />
            + IVA 12 % (se ignora si el cliente no lleva factura)
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={form.reembolso} onChange={(e) => setForm({ ...form, reembolso: e.target.checked })} />
            Reembolso de pauta
          </label>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="boton-secundario" onClick={onCerrar}>Cancelar</button>
          <button className="boton" disabled={guardando}>Crear cuenta</button>
        </div>
      </form>
    </Modal>
  );
}
