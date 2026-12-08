import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useEmpresa } from '../context/EmpresaContext';
import { usePersistedState } from '../hooks/usePersistedState';
import { dinero, fechaDia } from '../utils/formato';
import { Titulo, Modal, Campo, Tabla, Fila, Celda, Badge, Cargando, Vacio, ErrorAviso, BotonesFila, CalcDropdown, CALCULOS } from '../components/ui/Basicos';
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

// Segmento de ruta en /api/facturas: la factura es 'archivo', el comprobante 'comprobante'
const segmento = (tipo) => (tipo === 'factura' ? 'archivo' : 'comprobante');

// Abre la vista previa de un archivo (PDF/imagen) en una nueva pestaña
const verArchivo = async (cuotaId, tipo, idx = 0) => {
  const res = await api.get(`/facturas/${cuotaId}/${segmento(tipo)}/${idx}`, { responseType: 'blob' });
  window.open(URL.createObjectURL(res.data), '_blank');
};

export default function Facturas() {
  const qc = useQueryClient();
  const { puedeEditar } = useAuth();
  const { filtro } = useEmpresa();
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

  // Filtros de servidor: empresa (global) + proyecto. El filtro por fecha (fecha_pago)
  // se aplica en cliente con los selectores de Año/Mes.
  const params = { ...filtro };
  if (proyectoId) params.proyectoId = proyectoId;

  const { data: cuotas, isLoading } = useQuery({
    queryKey: ['cuotas', params],
    queryFn: () => api.get('/cuotas', { params }).then((r) => r.data),
  });
  const { data: proyectos = [] } = useQuery({
    queryKey: ['proyectos', filtro],
    queryFn: () => api.get('/proyectos', { params: filtro }).then((r) => r.data),
  });
  const { data: config } = useQuery({
    queryKey: ['config'],
    queryFn: () => api.get('/config').then((r) => r.data),
  });
  const tipoCambio = Number(config?.tipoCambio) || 7.8;

  const recargar = () => qc.invalidateQueries({ queryKey: ['cuotas'] });

  const crear = useMutation({
    mutationFn: (c) => api.post('/cuotas', c),
    onSuccess: () => { recargar(); setCreando(false); setError(null); },
    onError: (err) => setError(mensajeError(err)),
  });
  const cambiarEstado = useMutation({
    mutationFn: ({ id, estado }) => api.patch(`/cuotas/${id}/estado`, { estado }),
    onSuccess: recargar,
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

  return (
    <div>
      <Titulo accion={puedeEditar && <button className="boton" onClick={() => { setError(null); setCreando(true); }}>+ Nueva factura</button>}>
        Facturas
      </Titulo>

      {/* Filtros por estado */}
      <div className="flex flex-wrap gap-2 mb-3">
        {['TODAS', 'PENDIENTE', 'ENVIADA', 'VENCIDA', 'PAGADA'].map((v) => (
          <button key={v} onClick={() => setVista(v)}
            style={vista === v ? { backgroundImage: 'var(--accent-grad)' } : undefined}
            className={`px-3.5 py-1.5 rounded-xl text-sm border transition ${vista === v ? 'text-white border-transparent shadow-suave' : 'border-neutral-200 dark:border-neutral-700 hover:border-[color:var(--accent-from)]'}`}>
            {v === 'TODAS' ? 'Todas' : v.charAt(0) + v.slice(1).toLowerCase()}
            {v !== 'TODAS' && ` (${resumen.find((r) => r.estado === v).cantidad})`}
          </button>
        ))}
      </div>

      {/* Filtros por proyecto, tipo y rango de fechas (combinables con los de estado) */}
      <div className="flex flex-wrap items-end gap-3 mb-5">
        <div>
          <label className="etiqueta">Tipo (proyectos activos)</label>
          <div className="flex gap-2">
            {[['TODOS', 'Todos'], ['PROYECTO', 'Proyecto'], ['RECURRENTE', 'Recurrente']].map(([v, nombre]) => (
              <button key={v} onClick={() => setTipoFiltro(v)}
                style={tipoFiltro === v ? { backgroundImage: 'var(--accent-grad)' } : undefined}
                className={`px-3 py-2 rounded-xl text-sm border transition ${tipoFiltro === v ? 'text-white border-transparent shadow-suave' : 'border-neutral-200 dark:border-neutral-700 hover:border-[color:var(--accent-from)]'}`}>
                {nombre}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="etiqueta">Proyecto</label>
          <select className="campo !w-auto" value={proyectoId} onChange={(e) => setProyectoId(e.target.value)}>
            <option value="">Todos los proyectos</option>
            {proyectos.map((p) => <option key={p.id} value={p.id}>{p.nombre} — {p.cliente.nombre}</option>)}
          </select>
        </div>
        <div>
          <label className="etiqueta">Filtrar por fecha</label>
          <select className="campo !w-auto text-sm" value={campoFecha} onChange={(e) => setCampoFecha(e.target.value)}>
            {CAMPOS_FECHA.map(([v, nombre]) => <option key={v} value={v}>{nombre}</option>)}
          </select>
        </div>
        <div>
          <label className="etiqueta">Año</label>
          <select className="campo !w-auto text-sm" value={anio} onChange={(e) => setAnio(e.target.value)}>
            {ANIOS.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        <div>
          <label className="etiqueta">Mes</label>
          <select className="campo !w-auto text-sm" value={mes} onChange={(e) => setMes(e.target.value)}>
            <option value="">Todo el año</option>
            {MESES_LARGOS.map((nombre, i) => <option key={i} value={i}>{nombre}</option>)}
          </select>
        </div>
        {hayFiltros && <button className="boton-secundario" onClick={limpiarFiltros}>Limpiar filtros</button>}
      </div>

      {filtradas.length === 0 ? <Vacio>No hay facturas con estos filtros.</Vacio> : (
        <Tabla
          columnas={['Fecha envío', 'Fecha pago', 'Proyecto', 'Cliente', 'Empresa', 'Descripción', 'Monto', 'Archivos', 'Estado', '']}
          pie={(
            <tr>
              <td colSpan={6} className="px-4 py-2.5 text-right text-neutral-500 whitespace-nowrap">
                {filtradas.length} {filtradas.length === 1 ? 'factura' : 'facturas'}
              </td>
              <td className="px-4 py-2.5">
                <CalcDropdown calculo={calculo} setCalculo={setCalculo}>
                  <span className="text-[10px] uppercase tracking-wide text-neutral-400 block">{CALCULOS[calculo].etiqueta}</span>
                  <span className="font-bold text-[color:var(--accent-from)] whitespace-nowrap">{dinero(valorResumen, 'GTQ')}</span>
                </CalcDropdown>
              </td>
              <td colSpan={3} />
            </tr>
          )}
        >
          {filtradas.map((c) => (
            <Fila key={c.id}>
              <Celda className="whitespace-nowrap">{fechaDia(c.fechaEnvio)}</Celda>
              <Celda className="whitespace-nowrap">{fechaDia(c.fechaPago)}</Celda>
              <Celda><Link className="text-[color:var(--accent-from)] hover:underline" to={`/proyectos/${c.proyectoId}`}>{c.proyecto.nombre}</Link></Celda>
              <Celda>{c.proyecto.cliente.nombre}</Celda>
              <Celda>{c.proyecto.empresa.nombre}</Celda>
              <Celda>{c.descripcion || `Cuota ${c.numero}`}</Celda>
              <Celda className="font-semibold">{dinero(c.monto, c.moneda)}</Celda>
              <Celda className="whitespace-nowrap">
                <button type="button" title={c.tieneFactura ? 'Ver factura PDF' : 'Sin factura'} disabled={!c.tieneFactura}
                  className={c.tieneFactura ? 'hover:scale-110 transition' : 'opacity-25 cursor-default'}
                  onClick={() => c.tieneFactura && verArchivo(c.id, 'factura')}>📄</button>{' '}
                <button type="button" title={c.tieneComprobante ? 'Ver comprobante de pago' : 'Sin comprobante'} disabled={!c.tieneComprobante}
                  className={c.tieneComprobante ? 'hover:scale-110 transition' : 'opacity-25 cursor-default'}
                  onClick={() => c.tieneComprobante && verArchivo(c.id, 'comprobante')}>🧾</button>
              </Celda>
              <Celda>
                <EstadoDropdown
                  estado={c.estadoDerivado}
                  editable={puedeEditar}
                  onCambiar={(estado) => cambiarEstado.mutate({ id: c.id, estado })}
                />
              </Celda>
              <Celda>
                {puedeEditar && (
                  <div className="flex items-center gap-2 justify-end">
                    <BotonesFila onEditar={() => { setError(null); setEditando(c); }} />
                  </div>
                )}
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
  const [form, setForm] = useState({ proyectoId: '', descripcion: '', monto: '', moneda: 'GTQ', fechaVencimiento: '' });
  const elegirProyecto = (id) => {
    const p = proyectos.find((x) => x.id === Number(id));
    setForm({ ...form, proyectoId: id, moneda: p?.moneda || 'GTQ' });
  };
  return (
    <Modal abierto titulo="Nueva factura" onCerrar={onCerrar}>
      <form onSubmit={(e) => { e.preventDefault(); onCrear({ ...form, proyectoId: Number(form.proyectoId) }); }} className="space-y-3">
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
          <Campo etiqueta="Monto">
            <input type="number" step="0.01" min="0" className="campo" value={form.monto} onChange={(e) => setForm({ ...form, monto: e.target.value })} required />
          </Campo>
          <Campo etiqueta="Moneda">
            <select className="campo" value={form.moneda} onChange={(e) => setForm({ ...form, moneda: e.target.value })}>
              <option value="GTQ">GTQ</option>
              <option value="USD">USD</option>
            </select>
          </Campo>
          <Campo etiqueta="Fecha de vencimiento">
            <input type="date" className="campo" value={form.fechaVencimiento} onChange={(e) => setForm({ ...form, fechaVencimiento: e.target.value })} required />
          </Campo>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="boton-secundario" onClick={onCerrar}>Cancelar</button>
          <button className="boton" disabled={guardando}>Crear factura</button>
        </div>
      </form>
    </Modal>
  );
}
