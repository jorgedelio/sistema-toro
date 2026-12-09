import { useEffect, useId, useRef, useState } from 'react';
import { useParams, Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, CheckCircle2, Paperclip, Pencil, Plus, Printer, Trash2, X } from 'lucide-react';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useTema } from '../context/TemaContext';
import { useToast } from '../context/ToastContext';
import { dinero, fechaCorta, fechaDia, fechaInput, ETAPAS_PRODUCCION } from '../utils/formato';
import { calcularImpuestos } from '../utils/fiscal';
import { Flotante } from '../components/ui/Capas';
import { Titulo, Modal, Campo, Tabla, Fila, Celda, Cargando, ErrorAviso, BotonesFila, Confirmar, Volver, Panel, Segmentado, Badge } from '../components/ui/Basicos';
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
  // Semáforo con tokens semánticos (pasan AA sobre el vidrio)
  const ROJO = 'var(--tg-danger)', AMARILLO = 'var(--tg-warning)', VERDE = 'var(--tg-success)';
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
      <Volver to="/proyectos">Proyectos</Volver>
      <Titulo
        descripcion={(
          <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
            <Badge tono={p.estado === 'ACTIVO' ? 'success' : p.estado === 'PAUSADO' ? 'warning' : undefined}>{p.estado.charAt(0) + p.estado.slice(1).toLowerCase()}</Badge>
            <span>
              {p.cliente.nombre} · {p.empresa.nombre} · {p.tipo === 'RECURRENTE' ? `Recurrente ${dinero(p.valorTotal, p.moneda)}/mes` : `Proyecto ${dinero(p.valorTotal, p.moneda)}`} · {fechaCorta(p.fechaInicio)} – {p.fechaFin ? fechaCorta(p.fechaFin) : 'sin fin'}
            </span>
          </span>
        )}
        accion={(
          <>
            <button type="button" className="boton-secundario" title="Descargar reporte en PDF" onClick={descargarPDF}>
              <Printer aria-hidden="true" /> Reporte PDF
            </button>
            {puedeEditar && <BotonesFila onDuplicar={() => setDuplicando(true)} onEditar={() => abrirEdicion(p)} onEliminar={() => setEliminando(true)} />}
          </>
        )}
      >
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

      {/* Resumen financiero (lógica fiscal GT) */}
      {esRecurrente && (
        <div className="flex justify-end mb-3">
          <Segmentado
            etiqueta="Período de los indicadores"
            valor={vistaKPI}
            onCambiar={setVistaKPI}
            opciones={[{ valor: 'MENSUAL', etiqueta: 'Mensual' }, { valor: 'ANUAL', etiqueta: 'Anual' }]}
          />
        </div>
      )}
      <div className="grid grid-cols-1 min-[480px]:grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3 mb-3">
        <KpiCard titulo="Ingresos" valor={dinero(card.ingreso, monedaCard)} sub={subIngresos} className="tg-entra" style={{ '--i': 0 }} />
        <KpiCard titulo="Costos" valor={`−${dinero(card.costosDir, monedaCard)}`} sub="Costos directos" className="tg-entra" style={{ '--i': 1 }} />
        <KpiCard titulo="IVA" valor={`−${dinero(card.iva, monedaCard)}`} sub="12% incluido" className="tg-entra" style={{ '--i': 2 }} />
        <KpiCard titulo="ISR" valor={`−${dinero(card.isr, monedaCard)}`} sub="5% s/ base" className="tg-entra" style={{ '--i': 3 }} />
        <KpiCard destacado titulo="Ganancia" valor={dinero(card.ganancia, monedaCard)} sub="Utilidad neta" color={card.ganancia >= 0 ? VERDE : ROJO} className="tg-entra" style={{ '--i': 4 }} />
        <KpiCard titulo="ROI" valor={card.roi === null ? '—' : `${card.roi.toFixed(1)}%`} sub="Retorno sobre la inversión" color={card.roi === null ? undefined : colorROI(card.roi)} className="tg-entra" style={{ '--i': 5 }} />
      </div>

      {/* Plan de pagos */}
      <Panel
        titulo="Plan de pagos"
        subtitulo={p.tipo === 'RECURRENTE' ? 'Mensualidades autogeneradas' : `${p.cuotas.length} ${p.cuotas.length === 1 ? 'cuota' : 'cuotas'}`}
        className="mb-3"
        accion={puedeEditar && p.tipo === 'PROYECTO' && (
          <button className="boton-secundario" onClick={() => setNuevaCuota({ descripcion: '', monto: '', fechaVencimiento: '' })}><Plus aria-hidden="true" /> Cuota</button>
        )}
      >
        {p.cuotas.length === 0 ? <p className="text-sm text-tg-muted">Sin cuotas.</p> : (
        <Tabla
          plana
          columnas={['#', 'Descripción', 'Monto', 'Vence', 'Estado', 'Pago', '']}
          pie={(
            <tr>
              <td colSpan={2} />
              <td className="px-4 py-2.5">
                <span className="block text-xs font-medium text-tg-muted">Suma</span>
                <span className="block font-bold text-tg-ink whitespace-nowrap">{dinero(totalCuotas, 'GTQ')}</span>
              </td>
              <td colSpan={4} />
            </tr>
          )}
        >
          {p.cuotas.map((c) => {
            const est = estadoCuota(c);
            return (
              <Fila key={c.id}>
                <Celda className="text-tg-muted">{c.numero || '·'}</Celda>
                <Celda className="min-w-[160px]">{c.descripcion || `Cuota ${c.numero}`}</Celda>
                <Celda className="font-semibold whitespace-nowrap">{dinero(c.monto, c.moneda)}</Celda>
                <Celda className="whitespace-nowrap">{fechaDia(c.fechaVencimiento)}</Celda>
                <Celda>
                  <EstadoDropdown
                    estado={est}
                    editable={puedeEditar}
                    onCambiar={(estado) => cambiarEstadoCuota.mutate({ id: c.id, estado })}
                  />
                </Celda>
                <Celda className="whitespace-nowrap">{c.fechaPago ? `${fechaDia(c.fechaPago)}${c.numeroFactura ? ` · ${c.numeroFactura}` : ''}` : '—'}</Celda>
                <Celda>
                  {puedeEditar && (
                    <div className="flex items-center gap-0.5 justify-end whitespace-nowrap">
                      <button
                        className="tg-icono-boton chico"
                        title="Editar cuota" aria-label="Editar cuota"
                        onClick={() => { setError(null); setEditandoCuota({ ...c, estadoDerivado: est, proyecto: { nombre: p.nombre } }); }}
                      >
                        <Pencil />
                      </button>
                      <button
                        className="tg-boton-texto chico"
                        onClick={() => pagarCuota.mutate({ cuotaId: c.id, deshacer: c.estado === 'PAGADA' })}
                      >
                        {c.estado === 'PAGADA' ? 'Deshacer pago' : 'Marcar pagada'}
                      </button>
                      {p.tipo === 'PROYECTO' && c.estado !== 'PAGADA' && (
                        <button className="tg-icono-boton chico hover:!text-tg-danger" title="Eliminar cuota" aria-label="Eliminar cuota" onClick={() => borrarCuota.mutate(c.id)}><Trash2 /></button>
                      )}
                    </div>
                  )}
                </Celda>
              </Fila>
            );
          })}
        </Tabla>
        )}
      </Panel>

      {/* Costos directos */}
      <Panel
        titulo="Costos directos"
        subtitulo={p.costos.length ? `${p.costos.length} ${p.costos.length === 1 ? 'costo' : 'costos'}` : undefined}
        className="mb-3"
        accion={puedeEditar && <button className="boton-secundario" onClick={() => { setError(null); setCosto(costoVacio(p.id, p.empresaId, p.moneda, p.tipo)); }}><Plus aria-hidden="true" /> Costo</button>}
      >
        {p.costos.length === 0 ? <p className="text-sm text-tg-muted">Sin costos registrados para este proyecto.</p> : (
          <Tabla
            plana
            columnas={['Descripción', 'Monto', 'Periodicidad', 'Fecha', 'Comprobante', '']}
            pie={(
              <tr>
                <td />
                <td className="px-4 py-2.5">
                  <span className="block text-xs font-medium text-tg-muted">Suma</span>
                  <span className="block font-bold text-tg-ink whitespace-nowrap">{dinero(totalCostos, 'GTQ')}</span>
                </td>
                <td colSpan={4} />
              </tr>
            )}
          >
            {p.costos.map((c) => {
              const editarCosto = () => { setError(null); setCosto({ ...c, fecha: fechaInput(c.fecha), colaboradorId: c.colaboradorId || '' }); };
              return (
                <Fila key={c.id} onClick={puedeEditar ? editarCosto : undefined}>
                  <Celda className="min-w-[160px]">{c.descripcion}</Celda>
                  <Celda className="whitespace-nowrap">{dinero(c.monto, c.moneda)}</Celda>
                  <Celda>{PERIOD[c.periodicidad] || c.periodicidad}</Celda>
                  <Celda className="whitespace-nowrap">{fechaDia(c.fecha)}</Celda>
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
      </Panel>

      {/* Unidades de producción */}
      {p.unidades.length > 0 && (
        <Panel
          titulo="Unidades de producción"
          subtitulo={`${p.unidades.filter((un) => un.completada).length} de ${p.unidades.length} completadas`}
          className="mb-3"
          accion={<Link to="/produccion" className="tg-enlace text-sm inline-flex items-center gap-1 min-h-[32px]">Ver tablero <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" /></Link>}
        >
          <Tabla plana columnas={['Unidad', 'Etapa', 'Entrega', 'Colaboradores']}>
            {p.unidades.map((un) => (
              <Fila key={un.id}>
                <Celda className="font-medium">{un.nombre}</Celda>
                <Celda>
                  <span className="inline-flex items-center gap-1.5">
                    {ETAPAS_PRODUCCION.find((e) => e.id === un.etapa)?.nombre}
                    {un.completada && <CheckCircle2 className="w-4 h-4 text-tg-success" aria-label="Completada" />}
                  </span>
                </Celda>
                <Celda className="whitespace-nowrap">{un.fechaEntrega ? fechaCorta(un.fechaEntrega) : '—'}</Celda>
                <Celda>{un.asignaciones.map((a) => a.colaborador.nombre).join(', ') || '—'}</Celda>
              </Fila>
            ))}
          </Tabla>
        </Panel>
      )}

      {/* Actividad reciente (log del sistema) */}
      <ActividadReciente entidadTipo="PROYECTO" entidadId={p.id} />

      {/* Notas internas */}
      <section className="mt-6">
        <header className="tg-panel-cabeza">
          <h2 className="flex items-center gap-2"><IconoNota className="w-4 h-4 text-tg-accent-text" /> Notas internas</h2>
        </header>
        <PanelNotas entidadTipo="PROYECTO" entidadId={p.id} />
      </section>

      {/* Modal editar */}
      <Modal abierto={!!editando} titulo="Editar proyecto" onCerrar={() => setEditando(null)}>
        {editando && (
          <form onSubmit={(e) => { e.preventDefault(); guardarProyecto(); }} className="space-y-3">
            <ErrorAviso error={error} />
            <Campo etiqueta="Nombre">
              <input className="campo" value={editando.nombre} onChange={(e) => setEditando({ ...editando, nombre: e.target.value })} required />
            </Campo>
            <div className="grid grid-cols-1 min-[480px]:grid-cols-2 gap-3">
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
            <div className="grid grid-cols-1 min-[480px]:grid-cols-2 gap-3">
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
            <div className="grid grid-cols-1 min-[480px]:grid-cols-2 gap-3">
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
                {costo.periodicidad !== 'UNICA' && <p className="text-xs text-tg-muted mt-1">Mes a partir del cual se contabiliza el costo</p>}
              </Campo>
            </div>
            <div className="flex justify-between gap-2 pt-2">
              {costo.id ? <button type="button" className="tg-boton-texto" data-tono="danger" onClick={() => { setEliminandoCosto(costo); setCosto(null); }}><Trash2 className="w-4 h-4" aria-hidden="true" /> Eliminar</button> : <span />}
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
  const ancla = useRef(null);
  const id = useId();
  const lista = Array.isArray(costo.comprobantes) ? costo.comprobantes : [];
  const elegir = (e) => {
    const files = [...(e.target.files || [])];
    if (files.length) onSubir(files);
    e.target.value = ''; // permite volver a elegir el mismo archivo
  };
  if (!lista.length && !puedeEditar) return <span className="text-tg-muted">—</span>;
  return (
    <div className="relative inline-block" onClick={(e) => e.stopPropagation()}>
      <input ref={inputRef} type="file" multiple accept=".pdf,.png,.jpg,.jpeg" className="hidden" onChange={elegir} />
      {lista.length === 0 ? (
        <button
          type="button"
          className="tg-icono-boton chico disabled:opacity-50"
          title="Adjuntar comprobante" aria-label="Adjuntar comprobante"
          disabled={subiendo}
          onClick={() => inputRef.current?.click()}
        >
          {subiendo ? <span className="text-xs">…</span> : <Paperclip />}
        </button>
      ) : (
        <>
          <button
            type="button"
            ref={ancla}
            className="tg-boton-texto chico whitespace-nowrap"
            aria-haspopup="menu"
            aria-expanded={abierto}
            aria-controls={abierto ? id : undefined}
            onClick={() => setAbierto(!abierto)}
          >
            <Paperclip className="w-3.5 h-3.5" aria-hidden="true" /> {lista.length} {lista.length === 1 ? 'archivo' : 'archivos'}
          </button>
          {abierto && (
            <Flotante ancla={ancla} id={id} role="menu" etiqueta="Comprobantes" alinear="fin" onCerrar={() => setAbierto(false)} className="w-64 p-1.5">
              {lista.map((a, idx) => (
                <div key={idx} className="flex items-center gap-1">
                  <button type="button" role="menuitem" className="tg-menu-item flex-1 min-w-0" title={a.nombre} onClick={() => onAbrir(idx)}>
                    <span className="truncate">{a.nombre}</span>
                  </button>
                  {puedeEditar && (
                    <button type="button" className="tg-icono-boton chico hover:!text-tg-danger" title="Eliminar comprobante" aria-label={`Eliminar ${a.nombre}`} onClick={() => onEliminar(idx)}>
                      <X />
                    </button>
                  )}
                </div>
              ))}
              {puedeEditar && (
                <button
                  type="button"
                  role="menuitem"
                  className="tg-menu-item mt-1 border-t border-tg-line rounded-t-none text-tg-accent-text disabled:opacity-50"
                  disabled={subiendo}
                  onClick={() => inputRef.current?.click()}
                >
                  <Plus className="w-4 h-4" aria-hidden="true" /> {subiendo ? 'Subiendo…' : 'Agregar más'}
                </button>
              )}
            </Flotante>
          )}
        </>
      )}
    </div>
  );
}

