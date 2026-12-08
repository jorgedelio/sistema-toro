import { useEffect, useRef, useState } from 'react';
import { useParams, Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Pencil } from 'lucide-react';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useTema } from '../context/TemaContext';
import { useToast } from '../context/ToastContext';
import { dinero, fechaCorta, fechaDia, fechaInput, ETAPAS_PRODUCCION } from '../utils/formato';
import { calcularImpuestos } from '../utils/fiscal';
import { Titulo, Modal, Campo, Tabla, Fila, Celda, Cargando, ErrorAviso, BotonesFila, Confirmar } from '../components/ui/Basicos';
import KpiCard from '../components/ui/KpiCard';
import DuplicarProyectoModal from '../components/DuplicarProyectoModal';
import ModalEditarFactura from '../components/ModalEditarFactura';
import EstadoDropdown from '../components/EstadoDropdown';
import PanelNotas, { IconoNota } from '../components/PanelNotas';
import ActividadReciente from '../components/ActividadReciente';
import NotaFijadaHeader from '../components/NotaFijadaHeader';

// Costo directo nuevo asociado al proyecto (tipo DIRECTO, proyecto prellenado)
// Periodicidad por defecto según el tipo de proyecto: recurrente → MENSUAL, proyecto → UNICA
const costoVacio = (proyectoId, empresaId, moneda, tipoProyecto) => ({ empresaId, proyectoId, descripcion: '', monto: '', moneda: moneda || 'GTQ', tipo: 'DIRECTO', periodicidad: tipoProyecto === 'RECURRENTE' ? 'MENSUAL' : 'UNICA', fecha: new Date().toISOString().slice(0, 10), colaboradorId: '' });
const PERIOD = { UNICA: 'Única', MENSUAL: 'Mensual', ANUAL: 'Anual' };

export default function ProyectoDetalle() {
  const { id } = useParams();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { puedeEditar } = useAuth();
  const { oscuro } = useTema();
  const toast = useToast();
  const [editando, setEditando] = useState(null);
  const [vistaKPI, setVistaKPI] = useState('MENSUAL'); // solo proyectos RECURRENTE: MENSUAL | ANUAL
  const [nuevaCuota, setNuevaCuota] = useState(null);
  const [editandoCuota, setEditandoCuota] = useState(null);
  const [eliminando, setEliminando] = useState(false);
  const [duplicando, setDuplicando] = useState(false);
  const [costo, setCosto] = useState(null); // edición/creación de costo directo
  const [eliminandoCosto, setEliminandoCosto] = useState(null);
  const [error, setError] = useState(null);
  const [errorEliminar, setErrorEliminar] = useState(null);
  const [params, setParams] = useSearchParams();

  const { data: p, isLoading } = useQuery({
    queryKey: ['proyecto', id],
    queryFn: () => api.get(`/proyectos/${id}`).then((r) => r.data),
  });
  const { data: colaboradores = [] } = useQuery({
    queryKey: ['colaboradores'],
    queryFn: () => api.get('/colaboradores').then((r) => r.data),
  });
  const { data: config } = useQuery({ queryKey: ['config'], queryFn: () => api.get('/config').then((r) => r.data) });
  const tipoCambio = Number(config?.tipoCambio) || 7.80;

  const recargar = () => {
    qc.invalidateQueries({ queryKey: ['proyecto', id] });
    qc.invalidateQueries({ queryKey: ['proyectos'] });
  };

  const guardar = useMutation({
    mutationFn: (datos) => api.put(`/proyectos/${id}`, datos),
    onSuccess: (res, datos) => {
      recargar();
      setEditando(null);
      setError(null);
      const n = res.data?.cuotasEliminadas || 0;
      if (n > 0) {
        toast(`Se eliminaron ${n} ${n === 1 ? 'cuota pendiente' : 'cuotas pendientes'} posteriores al ${fechaDia(datos.fechaFin)}.`);
      }
    },
    onError: (err) => setError(mensajeError(err)),
  });

  // Confirma antes de guardar si el cambio de Recurrente→Proyecto con fecha de fin
  // eliminará cuotas pendientes posteriores a esa fecha.
  const guardarProyecto = () => {
    if (p.tipo === 'RECURRENTE' && editando.tipo === 'PROYECTO' && editando.fechaFin) {
      const ok = window.confirm(`¿Eliminar las cuotas pendientes posteriores al ${fechaDia(editando.fechaFin)}? Esta acción no se puede deshacer.`);
      if (!ok) return;
    }
    guardar.mutate(editando);
  };
  const pagarCuota = useMutation({
    mutationFn: ({ cuotaId, deshacer }) => api.post(`/cuotas/${cuotaId}/${deshacer ? 'despagar' : 'pagar'}`),
    onSuccess: recargar,
  });
  const agregarCuota = useMutation({
    mutationFn: (c) => api.post('/cuotas', { ...c, proyectoId: Number(id), moneda: p.moneda }),
    onSuccess: () => { recargar(); setNuevaCuota(null); },
    onError: (err) => setError(mensajeError(err)),
  });
  const borrarCuota = useMutation({
    mutationFn: (cuotaId) => api.delete(`/cuotas/${cuotaId}`),
    onSuccess: recargar,
  });
  const cambiarEstadoCuota = useMutation({
    mutationFn: ({ id: cuotaId, estado }) => api.patch(`/cuotas/${cuotaId}/estado`, { estado }),
    onSuccess: recargar, // refresca KPIs y plan de pagos
  });
  const guardarCosto = useMutation({
    mutationFn: (c) => (c.id ? api.put(`/costos/${c.id}`, c) : api.post('/costos', c)),
    onSuccess: () => { recargar(); qc.invalidateQueries({ queryKey: ['costos'] }); setCosto(null); setError(null); },
    onError: (err) => setError(mensajeError(err)),
  });
  const borrarCosto = useMutation({
    mutationFn: (cid) => api.delete(`/costos/${cid}`),
    onSuccess: () => { recargar(); qc.invalidateQueries({ queryKey: ['costos'] }); setEliminandoCosto(null); },
    onError: (err) => setError(mensajeError(err)),
  });
  // Comprobantes de costos (mismo patrón de adjuntos que oportunidades)
  const subirComprobante = useMutation({
    mutationFn: ({ costoId, files }) => {
      const fd = new FormData();
      files.forEach((f) => fd.append('comprobantes', f));
      return api.post(`/costos/${costoId}/comprobante`, fd);
    },
    onSuccess: recargar,
    onError: (err) => toast(mensajeError(err)),
  });
  const eliminarComprobante = useMutation({
    mutationFn: ({ costoId, idx }) => api.delete(`/costos/${costoId}/comprobante/${idx}`),
    onSuccess: recargar,
    onError: (err) => toast(mensajeError(err)),
  });
  const abrirComprobante = async (costoId, idx) => {
    const res = await api.get(`/costos/${costoId}/comprobante/${idx}`, { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };
  const borrarProyecto = useMutation({
    mutationFn: () => api.delete(`/proyectos/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['proyectos'] }); navigate('/proyectos'); },
    onError: (err) => setErrorEliminar(mensajeError(err)),
  });

  const abrirEdicion = (proy) => setEditando({
    nombre: proy.nombre, empresaId: proy.empresaId, clienteId: proy.clienteId, tipo: proy.tipo,
    valorTotal: Number(proy.valorTotal), moneda: proy.moneda, fechaInicio: fechaInput(proy.fechaInicio),
    fechaFin: fechaInput(proy.fechaFin), margenObjetivo: proy.margenObjetivo || '', estado: proy.estado, notas: proy.notas || '',
  });

  // Abrir el modal de edición al llegar con /proyectos/:id?editar=1
  useEffect(() => {
    if (p && params.get('editar') && !editando) {
      abrirEdicion(p);
      setParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p, params]);

  const descargarPDF = async () => {
    const tema = oscuro ? 'oscuro' : 'claro';
    const res = await api.get(`/proyectos/${id}/pdf`, { params: { tema }, responseType: 'blob' });
    const slug = (p?.nombre || 'proyecto').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').toLowerCase();
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reporte-${slug}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  if (isLoading || !p) return <Cargando />;
  const u = p.utilidad;

  // Totales de las tablas (en GTQ; convierte USD con el tipo de cambio de config)
  const aGTQ = (monto, moneda) => (moneda === 'USD' ? Number(monto || 0) * tipoCambio : Number(monto || 0));
  const totalCuotas = p.cuotas.reduce((s, c) => s + aGTQ(c.monto, c.moneda), 0);
  const totalCostos = p.costos.reduce((s, c) => s + aGTQ(c.monto, c.moneda), 0);

  // Resumen financiero (lógica fiscal GT, en GTQ)
  const ROJO = '#ef4444', AMARILLO = '#eab308', VERDE = '#22c55e';
  const fin = (() => {
    const ingreso = u.ingreso;
    const costosDir = u.costosDirectos; // solo costos directos (sin overhead prorrateado)
    const ganancia = ingreso - costosDir - u.iva - u.isr;
    const roi = costosDir > 0 ? (ganancia / costosDir) * 100 : null;
    return { ingreso, iva: u.iva, isr: u.isr, costosDir, ganancia, roi };
  })();
  const colorROI = (roi) => (roi < 0 ? ROJO : roi < 30 ? AMARILLO : VERDE);

  const hoy = new Date();
  const estadoCuota = (c) => c.estado === 'PAGADA' ? 'PAGADA' : c.estado === 'ENVIADA' ? 'ENVIADA' : new Date(c.fechaVencimiento) < hoy ? 'VENCIDA' : 'PENDIENTE';

  // KPIs de proyectos RECURRENTE: vista Mensual (1 mes) o Anual (meses restantes del año).
  const esRecurrente = p.tipo === 'RECURRENTE';
  const inicio = new Date(p.fechaInicio);
  const mesInicio = inicio > hoy ? inicio.getMonth() : hoy.getMonth();
  const mesesRestantes = 12 - mesInicio; // desde el mes actual/inicio hasta diciembre inclusive
  const mult = vistaKPI === 'ANUAL' ? mesesRestantes : 1;
  // Costos directos mensuales del proyecto (ANUAL se prorratea /12)
  const costoMensualDirecto = (p.costos || [])
    .filter((c) => c.tipo === 'DIRECTO')
    .reduce((s, c) => s + (c.periodicidad === 'ANUAL' ? Number(c.monto || 0) / 12 : Number(c.monto || 0)), 0);
  const finRecurrente = (() => {
    const ingreso = Number(p.valorTotal) * mult;
    const costosDir = costoMensualDirecto * mult;
    const { iva, isr } = calcularImpuestos(ingreso);
    const ganancia = ingreso - costosDir - iva - isr;
    const roi = costosDir > 0 ? (ganancia / costosDir) * 100 : null;
    return { ingreso, iva, isr, costosDir, ganancia, roi };
  })();
  // Tarjetas a mostrar: recurrente usa la base mensual/anual (en su moneda); puntual usa el total (GTQ).
  const card = esRecurrente ? finRecurrente : fin;
  const monedaCard = esRecurrente ? p.moneda : 'GTQ';
  const subIngresos = esRecurrente
    ? (vistaKPI === 'MENSUAL' ? 'por mes' : `${mesesRestantes} meses restantes`)
    : 'Total bruto';

  return (
    <div>
      <Link to="/proyectos" className="text-sm text-[color:var(--accent-from)] hover:underline">← Proyectos</Link>
      <Titulo accion={(
        <div className="flex gap-1 justify-end">
          <button
            type="button"
            title="Descargar reporte en PDF"
            aria-label="Descargar reporte en PDF"
            className="px-2 py-1 rounded-lg text-neutral-400 hover:text-[color:var(--accent-from)] hover:bg-neutral-100 dark:hover:bg-neutral-900 transition"
            onClick={descargarPDF}
          >
            <IconoImpresora />
          </button>
          {puedeEditar && <BotonesFila onDuplicar={() => setDuplicando(true)} onEditar={() => abrirEdicion(p)} onEliminar={() => setEliminando(true)} />}
        </div>
      )}>
        <span className="inline-flex items-center gap-2">{p.nombre}<NotaFijadaHeader entidadTipo="PROYECTO" entidadId={p.id} /></span>
      </Titulo>
      {duplicando && <DuplicarProyectoModal proyecto={p} onCerrar={() => setDuplicando(false)} />}
      <Confirmar
        abierto={eliminando}
        mensaje={`Se eliminará el proyecto "${p.nombre}" junto con sus cuotas y unidades de producción.`}
        onCerrar={() => { setEliminando(false); setErrorEliminar(null); }}
        onConfirmar={() => borrarProyecto.mutate()}
        pendiente={borrarProyecto.isPending}
        error={errorEliminar}
      />

      <div className="text-sm text-neutral-500 -mt-4 mb-6">
        {p.cliente.nombre} · {p.empresa.nombre} · {p.tipo === 'RECURRENTE' ? `Recurrente ${dinero(p.valorTotal, p.moneda)}/mes` : `Proyecto ${dinero(p.valorTotal, p.moneda)}`} · {fechaCorta(p.fechaInicio)} → {p.fechaFin ? fechaCorta(p.fechaFin) : 'sin fin'} · {p.estado}
      </div>

      {/* Resumen financiero (lógica fiscal GT) */}
      {esRecurrente && (
        <div className="flex justify-end mb-3">
          <div className="flex gap-1 rounded-xl border border-neutral-200 dark:border-neutral-800 p-1">
            {[['MENSUAL', 'Mensual'], ['ANUAL', 'Anual']].map(([v, n]) => (
              <button
                key={v}
                type="button"
                onClick={() => setVistaKPI(v)}
                style={vistaKPI === v ? { backgroundImage: 'var(--accent-grad)' } : undefined}
                className={`px-3 py-1 rounded-lg text-sm transition ${vistaKPI === v ? 'text-white' : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'}`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3 mb-6">
        <KpiCard titulo="Ingresos" valor={dinero(card.ingreso, monedaCard)} sub={subIngresos} />
        <KpiCard titulo="Costos" valor={`−${dinero(card.costosDir, monedaCard)}`} sub="Costos directos" />
        <KpiCard titulo="IVA" valor={`−${dinero(card.iva, monedaCard)}`} sub="12% incluido" />
        <KpiCard titulo="ISR" valor={`−${dinero(card.isr, monedaCard)}`} sub="5% s/ base" />
        <KpiCard destacado titulo="Ganancia" valor={dinero(card.ganancia, monedaCard)} sub="Utilidad neta" color={card.ganancia >= 0 ? VERDE : ROJO} />
        <KpiCard titulo="ROI" valor={card.roi === null ? '—' : `${card.roi.toFixed(1)}%`} sub="Retorno sobre la inversión" color={card.roi === null ? undefined : colorROI(card.roi)} />
      </div>

      {/* Plan de pagos */}
      <div className="flex items-center justify-between mb-3">
        <h2 className="!text-xl">Plan de pagos {p.tipo === 'RECURRENTE' && <span className="text-sm text-neutral-500">(mensualidades autogeneradas)</span>}</h2>
        {puedeEditar && p.tipo === 'PROYECTO' && (
          <button className="boton-secundario text-sm" onClick={() => setNuevaCuota({ descripcion: '', monto: '', fechaVencimiento: '' })}>+ Cuota</button>
        )}
      </div>
      <div className="mb-6">
        <Tabla
          columnas={['#', 'Descripción', 'Monto', 'Vence', 'Estado', 'Pago', '']}
          pie={p.cuotas.length > 0 && (
            <tr>
              <td colSpan={2} />
              <td className="px-4 py-2.5">
                <span className="text-[10px] uppercase tracking-wide text-neutral-500 block">SUMA</span>
                <span className="font-bold text-[color:var(--accent-from)] whitespace-nowrap">{dinero(totalCuotas, 'GTQ')}</span>
              </td>
              <td colSpan={4} />
            </tr>
          )}
        >
          {p.cuotas.map((c) => {
            const est = estadoCuota(c);
            return (
              <Fila key={c.id}>
                <Celda>{c.numero || '·'}</Celda>
                <Celda>{c.descripcion || `Cuota ${c.numero}`}</Celda>
                <Celda className="font-semibold">{dinero(c.monto, c.moneda)}</Celda>
                <Celda>{fechaDia(c.fechaVencimiento)}</Celda>
                <Celda>
                  <EstadoDropdown
                    estado={est}
                    editable={puedeEditar}
                    onCambiar={(estado) => cambiarEstadoCuota.mutate({ id: c.id, estado })}
                  />
                </Celda>
                <Celda>{c.fechaPago ? `${fechaDia(c.fechaPago)}${c.numeroFactura ? ` · ${c.numeroFactura}` : ''}` : '—'}</Celda>
                <Celda>
                  {puedeEditar && (
                    <div className="flex items-center gap-2 justify-end">
                      <button
                        className="p-1 rounded text-neutral-400 hover:text-toro-naranja dark:hover:text-toro-naranja-claro transition"
                        title="Editar cuota" aria-label="Editar cuota"
                        onClick={() => { setError(null); setEditandoCuota({ ...c, estadoDerivado: est, proyecto: { nombre: p.nombre } }); }}
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        className="text-xs text-[color:var(--accent-from)] hover:underline"
                        onClick={() => pagarCuota.mutate({ cuotaId: c.id, deshacer: c.estado === 'PAGADA' })}
                      >
                        {c.estado === 'PAGADA' ? 'Deshacer pago' : 'Marcar pagada'}
                      </button>
                      {p.tipo === 'PROYECTO' && c.estado !== 'PAGADA' && (
                        <button className="text-xs text-red-500 hover:underline" onClick={() => borrarCuota.mutate(c.id)}>Eliminar</button>
                      )}
                    </div>
                  )}
                </Celda>
              </Fila>
            );
          })}
        </Tabla>
      </div>

      {/* Costos directos */}
      <div className="flex items-center justify-between mb-3">
        <h2 className="!text-xl">Costos directos</h2>
        {puedeEditar && <button className="boton-secundario !py-1.5 text-sm" onClick={() => { setError(null); setCosto(costoVacio(p.id, p.empresaId, p.moneda, p.tipo)); }}>+ Costo</button>}
      </div>
      <div className="mb-6">
        {p.costos.length === 0 ? <p className="text-neutral-500">Sin costos registrados para este proyecto.</p> : (
          <Tabla
            columnas={['Descripción', 'Monto', 'Periodicidad', 'Fecha', 'Comprobante', '']}
            pie={(
              <tr>
                <td />
                <td className="px-4 py-2.5">
                  <span className="text-[10px] uppercase tracking-wide text-neutral-500 block">SUMA</span>
                  <span className="font-bold text-[color:var(--accent-from)] whitespace-nowrap">{dinero(totalCostos, 'GTQ')}</span>
                </td>
                <td colSpan={4} />
              </tr>
            )}
          >
            {p.costos.map((c) => {
              const editarCosto = () => { setError(null); setCosto({ ...c, fecha: fechaInput(c.fecha), colaboradorId: c.colaboradorId || '' }); };
              return (
                <Fila key={c.id} onClick={puedeEditar ? editarCosto : undefined}>
                  <Celda>{c.descripcion}</Celda>
                  <Celda>{dinero(c.monto, c.moneda)}</Celda>
                  <Celda>{PERIOD[c.periodicidad] || c.periodicidad}</Celda>
                  <Celda>{fechaDia(c.fecha)}</Celda>
                  <Celda>
                    <CeldaComprobantes
                      costo={c}
                      puedeEditar={puedeEditar}
                      subiendo={subirComprobante.isPending && subirComprobante.variables?.costoId === c.id}
                      onSubir={(files) => subirComprobante.mutate({ costoId: c.id, files })}
                      onAbrir={(idx) => abrirComprobante(c.id, idx)}
                      onEliminar={(idx) => eliminarComprobante.mutate({ costoId: c.id, idx })}
                    />
                  </Celda>
                  <Celda>{puedeEditar && <BotonesFila onEditar={editarCosto} onEliminar={() => setEliminandoCosto(c)} />}</Celda>
                </Fila>
              );
            })}
          </Tabla>
        )}
      </div>

      {/* Unidades de producción */}
      {p.unidades.length > 0 && (
        <>
          <h2 className="!text-xl mb-3">Unidades de producción <Link to="/produccion" className="text-sm text-[color:var(--accent-from)] hover:underline font-sans">ver kanban →</Link></h2>
          <Tabla columnas={['Unidad', 'Etapa', 'Entrega', 'Colaboradores']}>
            {p.unidades.map((un) => (
              <Fila key={un.id}>
                <Celda>{un.nombre}</Celda>
                <Celda>{ETAPAS_PRODUCCION.find((e) => e.id === un.etapa)?.nombre}{un.completada ? ' ✓' : ''}</Celda>
                <Celda>{un.fechaEntrega ? fechaCorta(un.fechaEntrega) : '—'}</Celda>
                <Celda>{un.asignaciones.map((a) => a.colaborador.nombre).join(', ') || '—'}</Celda>
              </Fila>
            ))}
          </Tabla>
        </>
      )}

      {/* Actividad reciente (log del sistema) */}
      <div className="mt-8" />
      <ActividadReciente entidadTipo="PROYECTO" entidadId={p.id} />

      {/* Notas internas */}
      <h2 className="!text-xl mb-3 mt-8 flex items-center gap-2"><IconoNota className="w-5 h-5 text-[color:var(--accent-from)]" /> Notas</h2>
      <PanelNotas entidadTipo="PROYECTO" entidadId={p.id} />

      {/* Modal editar */}
      <Modal abierto={!!editando} titulo="Editar proyecto" onCerrar={() => setEditando(null)}>
        {editando && (
          <form onSubmit={(e) => { e.preventDefault(); guardarProyecto(); }} className="space-y-3">
            <ErrorAviso error={error} />
            <Campo etiqueta="Nombre">
              <input className="campo" value={editando.nombre} onChange={(e) => setEditando({ ...editando, nombre: e.target.value })} required />
            </Campo>
            <div className="grid grid-cols-2 gap-3">
              <Campo etiqueta="Tipo">
                <select className="campo" value={editando.tipo} onChange={(e) => setEditando({ ...editando, tipo: e.target.value })}>
                  <option value="PROYECTO">Proyecto (con fecha de fin)</option>
                  <option value="RECURRENTE">Recurrente (mensualidad)</option>
                </select>
              </Campo>
              <Campo etiqueta={editando.tipo === 'RECURRENTE' ? 'Valor mensual' : 'Valor total'}>
                <input type="number" step="0.01" className="campo" value={editando.valorTotal} onChange={(e) => setEditando({ ...editando, valorTotal: e.target.value })} />
              </Campo>
              <Campo etiqueta="Estado">
                <select className="campo" value={editando.estado} onChange={(e) => setEditando({ ...editando, estado: e.target.value })}>
                  <option value="ACTIVO">Activo</option>
                  <option value="PAUSADO">Pausado</option>
                  <option value="TERMINADO">Terminado</option>
                </select>
              </Campo>
              <Campo etiqueta="Fecha de inicio">
                <input type="date" className="campo" value={editando.fechaInicio} onChange={(e) => setEditando({ ...editando, fechaInicio: e.target.value })} />
              </Campo>
              {editando.tipo === 'PROYECTO' && (
                <Campo etiqueta="Fecha de fin">
                  <input type="date" className="campo" value={editando.fechaFin} onChange={(e) => setEditando({ ...editando, fechaFin: e.target.value })} />
                </Campo>
              )}
              <Campo etiqueta="Margen objetivo (%)">
                <input type="number" className="campo" value={editando.margenObjetivo} onChange={(e) => setEditando({ ...editando, margenObjetivo: e.target.value })} />
              </Campo>
            </div>
            <Campo etiqueta="Notas">
              <textarea className="campo" rows={2} value={editando.notas} onChange={(e) => setEditando({ ...editando, notas: e.target.value })} />
            </Campo>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="boton-secundario" onClick={() => setEditando(null)}>Cancelar</button>
              <button className="boton" disabled={guardar.isPending}>Guardar</button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal nueva cuota */}
      <Modal abierto={!!nuevaCuota} titulo="Agregar cuota" onCerrar={() => setNuevaCuota(null)}>
        {nuevaCuota && (
          <form onSubmit={(e) => { e.preventDefault(); agregarCuota.mutate(nuevaCuota); }} className="space-y-3">
            <ErrorAviso error={error} />
            <Campo etiqueta="Descripción">
              <input className="campo" value={nuevaCuota.descripcion} onChange={(e) => setNuevaCuota({ ...nuevaCuota, descripcion: e.target.value })} />
            </Campo>
            <div className="grid grid-cols-2 gap-3">
              <Campo etiqueta="Monto">
                <input type="number" step="0.01" className="campo" value={nuevaCuota.monto} onChange={(e) => setNuevaCuota({ ...nuevaCuota, monto: e.target.value })} required />
              </Campo>
              <Campo etiqueta="Fecha de vencimiento">
                <input type="date" className="campo" value={nuevaCuota.fechaVencimiento} onChange={(e) => setNuevaCuota({ ...nuevaCuota, fechaVencimiento: e.target.value })} required />
              </Campo>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="boton-secundario" onClick={() => setNuevaCuota(null)}>Cancelar</button>
              <button className="boton" disabled={agregarCuota.isPending}>Agregar</button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal editar cuota del plan de pagos (mismo modal completo que en Facturas) */}
      {editandoCuota && (
        <ModalEditarFactura
          factura={editandoCuota}
          onClose={() => setEditandoCuota(null)}
          onGuardado={recargar}
        />
      )}

      {/* Modal crear/editar costo directo del proyecto */}
      <Modal abierto={!!costo} titulo={costo?.id ? 'Editar costo' : 'Nuevo costo'} onCerrar={() => setCosto(null)} ancho="max-w-xl">
        {costo && (
          <form onSubmit={(e) => { e.preventDefault(); guardarCosto.mutate(costo); }} className="space-y-3">
            <ErrorAviso error={error} />
            <Campo etiqueta="Descripción">
              <input className="campo" value={costo.descripcion} onChange={(e) => setCosto({ ...costo, descripcion: e.target.value })} required />
            </Campo>
            <Campo etiqueta="Proyecto">
              <input className="campo" value={p.nombre} disabled />
            </Campo>
            <div className="grid grid-cols-2 gap-3">
              <Campo etiqueta="Monto"><input type="number" step="0.01" min="0" className="campo" value={costo.monto} onChange={(e) => setCosto({ ...costo, monto: e.target.value })} required /></Campo>
              <Campo etiqueta="Moneda">
                <select className="campo" value={costo.moneda} onChange={(e) => setCosto({ ...costo, moneda: e.target.value })}><option value="GTQ">GTQ</option><option value="USD">USD</option></select>
              </Campo>
              <Campo etiqueta="Colaborador (opcional)">
                <select className="campo" value={costo.colaboradorId} onChange={(e) => setCosto({ ...costo, colaboradorId: e.target.value || '' })}>
                  <option value="">— Ninguno —</option>
                  {colaboradores.map((col) => <option key={col.id} value={col.id}>{col.nombre}</option>)}
                </select>
              </Campo>
              <Campo etiqueta="Periodicidad">
                <select className="campo" value={costo.periodicidad} onChange={(e) => setCosto({ ...costo, periodicidad: e.target.value })}>
                  <option value="UNICA">Único</option><option value="MENSUAL">Mensual</option>
                </select>
              </Campo>
              <Campo etiqueta={costo.periodicidad === 'UNICA' ? 'Fecha del gasto' : 'Desde'}>
                <input type="date" className="campo" value={costo.fecha} onChange={(e) => setCosto({ ...costo, fecha: e.target.value })} required={costo.periodicidad === 'UNICA'} />
                {costo.periodicidad !== 'UNICA' && <p className="text-xs text-neutral-500 mt-1">Mes a partir del cual se contabiliza el costo</p>}
              </Campo>
            </div>
            <div className="flex justify-between gap-2 pt-2">
              {costo.id ? <button type="button" className="text-red-500 text-sm hover:underline" onClick={() => { setEliminandoCosto(costo); setCosto(null); }}>Eliminar</button> : <span />}
              <div className="flex gap-2">
                <button type="button" className="boton-secundario" onClick={() => setCosto(null)}>Cancelar</button>
                <button className="boton" disabled={guardarCosto.isPending}>Guardar</button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      <Confirmar
        abierto={!!eliminandoCosto}
        mensaje={eliminandoCosto ? `Se enviará el costo "${eliminandoCosto.descripcion}" a la papelera.` : ''}
        onCerrar={() => setEliminandoCosto(null)}
        onConfirmar={() => borrarCosto.mutate(eliminandoCosto.id)}
        pendiente={borrarCosto.isPending}
      />
    </div>
  );
}

// Celda de comprobantes de un costo: clip para adjuntar el primero; con archivos,
// badge con contador que abre un mini panel (abrir en pestaña nueva / eliminar /
// agregar más). stopPropagation: la fila entera abre el modal de edición.
function CeldaComprobantes({ costo, puedeEditar, subiendo, onSubir, onAbrir, onEliminar }) {
  const [abierto, setAbierto] = useState(false);
  const inputRef = useRef(null);
  const lista = Array.isArray(costo.comprobantes) ? costo.comprobantes : [];
  const elegir = (e) => {
    const files = [...(e.target.files || [])];
    if (files.length) onSubir(files);
    e.target.value = ''; // permite volver a elegir el mismo archivo
  };
  if (!lista.length && !puedeEditar) return <span className="text-neutral-500">—</span>;
  return (
    <div className="relative inline-block" onClick={(e) => e.stopPropagation()}>
      <input ref={inputRef} type="file" multiple accept=".pdf,.png,.jpg,.jpeg" className="hidden" onChange={elegir} />
      {lista.length === 0 ? (
        <button
          type="button"
          className="p-1 rounded text-neutral-400 hover:text-[color:var(--accent-from)] transition disabled:opacity-50"
          title="Adjuntar comprobante" aria-label="Adjuntar comprobante"
          disabled={subiendo}
          onClick={() => inputRef.current?.click()}
        >
          {subiendo ? '…' : '📎'}
        </button>
      ) : (
        <>
          <button
            type="button"
            className="text-xs px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:text-[color:var(--accent-from)] transition whitespace-nowrap"
            onClick={() => setAbierto(!abierto)}
          >
            📎 {lista.length} {lista.length === 1 ? 'archivo' : 'archivos'}
          </button>
          {abierto && (
            <div className="absolute right-0 z-20 mt-1 w-64 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 shadow-flotante p-2 space-y-1">
              {lista.map((a, idx) => (
                <div key={idx} className="flex items-center gap-2 text-xs">
                  <button type="button" className="flex-1 text-left truncate hover:text-[color:var(--accent-from)] hover:underline" title={a.nombre} onClick={() => onAbrir(idx)}>
                    {a.nombre}
                  </button>
                  {puedeEditar && (
                    <button type="button" className="text-neutral-400 hover:text-red-500 shrink-0" title="Eliminar comprobante" aria-label="Eliminar comprobante" onClick={() => onEliminar(idx)}>
                      ✕
                    </button>
                  )}
                </div>
              ))}
              {puedeEditar && (
                <button
                  type="button"
                  className="w-full text-left text-xs text-[color:var(--accent-from)] hover:underline pt-1 border-t border-neutral-100 dark:border-neutral-800 disabled:opacity-50"
                  disabled={subiendo}
                  onClick={() => inputRef.current?.click()}
                >
                  {subiendo ? 'Subiendo…' : '+ Agregar más'}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// Ícono de impresora (line-icon, mismo estilo de iconografía del sistema)
function IconoImpresora() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 9V2h12v7" />
      <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
      <rect x="6" y="14" width="12" height="8" rx="1" />
    </svg>
  );
}
