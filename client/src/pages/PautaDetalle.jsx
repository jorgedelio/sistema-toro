import { useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useTema } from '../context/TemaContext';
import { dinero, fechaCorta, fechaInput } from '../utils/formato';
import { Titulo, Modal, Campo, Tabla, Fila, Celda, Badge, Cargando, Vacio, ErrorAviso, BotonesFila, Confirmar, CalcDropdown, CALCULOS } from '../components/ui/Basicos';
import { usePersistedState } from '../hooks/usePersistedState';
import KpiCard from '../components/ui/KpiCard';
import { MESES_LARGOS } from './Pautas';

const ROJO = '#ef4444', AMARILLO = '#eab308', VERDE = '#22c55e';
// Convierte montos entre GTQ y USD
const conv = (monto, from, to, tc) => {
  const m = Number(monto || 0);
  if (!from || !to || from === to) return m;
  return from === 'USD' ? m * tc : m / tc;
};
const aGTQ = (m, moneda, tc) => conv(m, moneda, 'GTQ', tc);
const n1 = (x) => (Math.round(x * 10) / 10).toLocaleString('es-GT', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const ESTADOS_CAMP = { ACTIVA: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300', PAUSADA: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300', FINALIZADA: 'bg-neutral-200 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400' };
const campaniaVacia = (pautaId, moneda) => ({ nombre: '', pautaId, presupuesto: 0, moneda: moneda || 'GTQ', leads: 0, fechaInicio: new Date().toISOString().slice(0, 10), fechaFin: '', estado: 'ACTIVA' });
// Costo nuevo asociado a la pauta: tipo "Directo (de una pauta)" con la pauta prellenada
const costoVacio = (pautaId, empresaId, moneda) => ({ empresaId, pautaId, descripcion: '', monto: '', moneda: moneda || 'GTQ', tipo: 'DIRECTO', periodicidad: 'UNICA', fecha: new Date().toISOString().slice(0, 10) });

export default function PautaDetalle() {
  const { id } = useParams();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { puedeEditar } = useAuth();
  const { oscuro } = useTema();
  const [editPauta, setEditPauta] = useState(null);
  const [eliminandoPauta, setEliminandoPauta] = useState(false);
  const [campania, setCampania] = useState(null); // edición/creación de campaña
  const [eliminandoCamp, setEliminandoCamp] = useState(null);
  const [costo, setCosto] = useState(null); // edición/creación de costo asociado a la pauta
  const [eliminandoCosto, setEliminandoCosto] = useState(null);
  const [conImpuestos, setConImpuestos] = useState(false); // toggle solo de UI (no se persiste)
  const [calcPresupuesto, setCalcPresupuesto] = usePersistedState('pautaDetalle.calcPresupuesto', 'SUMA');
  const [calcLeads, setCalcLeads] = usePersistedState('pautaDetalle.calcLeads', 'SUMA');
  const [error, setError] = useState(null);

  const { data: config } = useQuery({ queryKey: ['config'], queryFn: () => api.get('/config').then((r) => r.data) });
  const tc = Number(config?.tipoCambio) || 7.8;

  const { data: p, isLoading } = useQuery({
    queryKey: ['pauta', id],
    queryFn: () => api.get(`/pautas/${id}`).then((r) => r.data),
  });

  const recargar = () => { qc.invalidateQueries({ queryKey: ['pauta', id] }); qc.invalidateQueries({ queryKey: ['pautas'] }); qc.invalidateQueries({ queryKey: ['campanias'] }); qc.invalidateQueries({ queryKey: ['costos'] }); };

  const guardarPauta = useMutation({
    mutationFn: (d) => api.patch(`/pautas/${id}`, d),
    onSuccess: () => { recargar(); setEditPauta(null); setError(null); },
    onError: (err) => setError(mensajeError(err)),
  });
  const borrarPauta = useMutation({
    mutationFn: () => api.delete(`/pautas/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['pautas'] }); navigate('/pautas'); },
  });
  const guardarCampania = useMutation({
    mutationFn: (c) => (c.id ? api.patch(`/campanias/${c.id}`, c) : api.post('/campanias', c)),
    onSuccess: () => { recargar(); setCampania(null); setError(null); },
    onError: (err) => setError(mensajeError(err)),
  });
  const borrarCampania = useMutation({
    mutationFn: (cid) => api.delete(`/campanias/${cid}`),
    onSuccess: () => { recargar(); setEliminandoCamp(null); },
  });
  const guardarCosto = useMutation({
    mutationFn: (c) => (c.id ? api.put(`/costos/${c.id}`, c) : api.post('/costos', c)),
    onSuccess: () => { recargar(); setCosto(null); setError(null); },
    onError: (err) => setError(mensajeError(err)),
  });
  const borrarCosto = useMutation({
    mutationFn: (cid) => api.delete(`/costos/${cid}`),
    onSuccess: () => { recargar(); setEliminandoCosto(null); },
  });

  const descargarPDF = async () => {
    const res = await api.get(`/pautas/${id}/pdf`, { params: { tema: oscuro ? 'oscuro' : 'claro', impuestos: conImpuestos }, responseType: 'blob' });
    const slug = (p?.nombre || 'pauta').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').toLowerCase();
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pauta-${slug}-${p.mes}-${p.anio}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  if (isLoading || !p) return <Cargando />;

  const moneda = p.moneda;
  const ventas = Number(p.ventas), leads = p.leads, pedidos = p.pedidos, meta = Number(p.meta), comision = Number(p.comision);

  // Días del mes de la pauta y días transcurridos (mes actual = día de hoy; mes pasado = mes completo)
  const hoy = new Date();
  const diasMes = new Date(p.anio, p.mes, 0).getDate();
  const esMesActual = p.anio === hoy.getFullYear() && p.mes === hoy.getMonth() + 1;
  const esPasado = p.anio < hoy.getFullYear() || (p.anio === hoy.getFullYear() && p.mes < hoy.getMonth() + 1);
  const diasTranscurridos = esMesActual ? hoy.getDate() : esPasado ? diasMes : 0;
  const diasRestantes = Math.max(0, diasMes - diasTranscurridos);

  const leadsDia = diasTranscurridos > 0 ? leads / diasTranscurridos : 0;
  const ticket = pedidos > 0 ? ventas / pedidos : null;
  const progresoMeta = meta > 0 ? (ventas / meta) * 100 : 0;
  const tendencia = (ventas > 0 && diasTranscurridos > 0) ? (ventas / diasTranscurridos) * diasMes : 0;
  const tendenciaPct = meta > 0 ? (tendencia / meta) * 100 : 0;

  const campanias = p.campanias || [];
  const pautaTotal = campanias.reduce((s, c) => s + conv(c.presupuesto, c.moneda, moneda, tc), 0);
  // Costos de la pauta: los de sus campañas (CostoCampania) + los del módulo Costos asociados directamente (pautaId)
  const PERIOD = { UNICA: 'Única', MENSUAL: 'Mensual', ANUAL: 'Anual' };
  const costosCampania = campanias.flatMap((c) => (c.costos || []).map((x) => ({ key: `cc-${x.id}`, origen: 'campania', descripcion: x.descripcion, tipo: x.tipo || '—', monto: x.monto, moneda: x.moneda, periodicidad: x.periodicidad })));
  const costosPauta = (p.costos || []).map((x) => ({ key: `co-${x.id}`, origen: 'costo', raw: x, descripcion: x.descripcion, tipo: x.tipo === 'FIJO' ? 'Fijo' : 'Directo', monto: x.monto, moneda: x.moneda, periodicidad: PERIOD[x.periodicidad] || x.periodicidad }));
  const costos = [...costosCampania, ...costosPauta];
  const costosTotal = costos.reduce((s, c) => s + conv(c.monto, c.moneda, moneda, tc), 0);

  const peso = ventas > 0 ? (pautaTotal / ventas) * 100 : 0;
  const cpm = leads > 0 ? pautaTotal / leads : 0;
  const cpp = pedidos > 0 ? pautaTotal / pedidos : 0;
  const roas = pautaTotal > 0 ? ventas / pautaTotal : 0;
  const cac = pedidos > 0 ? costosTotal / pedidos : 0;

  // Resumen financiero (en GTQ): la comisión SIEMPRE se ingresa sin IVA (valor base)
  const comisionBase = aGTQ(comision, moneda, tc);
  const costosDirectos = (p.costos || []).reduce((s, c) => s + aGTQ(c.monto, c.moneda, tc), 0);
  // El toggle "Impuestos" (solo UI) decide si se agregan/desglosan los impuestos sobre la base
  const finIva = conImpuestos ? comisionBase * 0.12 : 0;
  const finIsr = conImpuestos ? comisionBase * 0.05 : 0;
  const comisionMostrada = conImpuestos ? comisionBase * 1.12 : comisionBase; // ON: agrega 12% de IVA
  const finGanancia = comisionMostrada - finIva - finIsr - costosDirectos;
  const finRoi = costosDirectos > 0 ? (finGanancia / costosDirectos) * 100 : null;
  const colorROI = (roi) => (roi < 0 ? ROJO : roi < 30 ? AMARILLO : VERDE);

  // Semáforos
  const colMayor = (v, verde, amar) => (v >= verde ? VERDE : v >= amar ? AMARILLO : ROJO); // mayor = mejor
  const colMenor = (v, verde, amar) => (v < verde ? VERDE : v <= amar ? AMARILLO : ROJO); // menor = mejor
  const m = (x) => `${dinero(x, moneda)}`;
  // Monto sin decimales (para "Meta: Q50,000")
  const m0 = (x) => `${moneda === 'USD' ? '$' : 'Q'}${Number(x || 0).toLocaleString('es-GT', { maximumFractionDigits: 0 })}`;
  // Conversión a USD del monto (en la moneda de la pauta) usando el tipo de cambio del sistema
  const usd = (x) => `${dinero(moneda === 'USD' ? Number(x || 0) : Number(x || 0) / tc, 'USD')} USD`;

  return (
    <div>
      <Link to="/pautas" className="text-sm text-[color:var(--accent-from)] hover:underline">← Pautas</Link>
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
          {puedeEditar && <BotonesFila onEditar={() => { setError(null); setEditPauta({ ...p, empresaId: p.empresaId }); }} onEliminar={() => setEliminandoPauta(true)} />}
        </div>
      )}>
        {p.nombre}
      </Titulo>
      <div className="text-sm text-neutral-500 -mt-4 mb-6">{p.empresa.nombre} · {MESES_LARGOS[p.mes - 1]} {p.anio}</div>

      {/* B) KPIs de resultados */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3 mb-6">
        <KpiCard grande titulo="Ventas" valor={m(ventas)} sub={usd(ventas)} />
        <KpiCard grande titulo="Leads" valor={leads.toLocaleString('es-GT')} sub={`${Math.round(leadsDia)} Leads/día`} />
        <KpiCard grande titulo="Pedidos" valor={pedidos.toLocaleString('es-GT')} sub="Clientes cerrados" />
        <KpiCard grande titulo="Ticket promedio" valor={ticket === null ? '—' : m(ticket)} sub={ticket === null ? null : usd(ticket)} />
        <KpiCard grande titulo="Progreso meta" valor={`${n1(progresoMeta)}%`} color={colMayor(progresoMeta, 80, 50)} progreso={progresoMeta} sub={`Meta: ${m0(meta)}`} />
        <KpiCard grande titulo="Tendencia" valor={m(tendencia)} color={colMayor(tendenciaPct, 80, 50)} progreso={tendenciaPct} sub={`${diasRestantes} días restantes`} />
      </div>

      {/* C) Tabla de campañas */}
      <div className="flex items-center justify-between mb-3">
        <h2 className="!text-xl">Campañas</h2>
        {puedeEditar && <button className="boton-secundario !py-1.5 text-sm" onClick={() => { setError(null); setCampania(campaniaVacia(p.id, moneda)); }}>+ Campaña</button>}
      </div>
      {campanias.length === 0 ? <Vacio>Sin campañas. Agrega una con “+ Campaña”.</Vacio> : (
        <div className="mb-6">
          <Tabla
            columnas={['Descripción', 'Presupuesto', 'Leads', 'Fecha inicio', 'Fecha fin', 'Estado', '']}
            pie={(
              <tr>
                <td className="px-4 py-2.5 text-right text-neutral-500 whitespace-nowrap">{campanias.length} {campanias.length === 1 ? 'campaña' : 'campañas'}</td>
                <td className="px-4 py-2.5 whitespace-nowrap">
                  <CalcDropdown calculo={calcPresupuesto} setCalculo={setCalcPresupuesto}>
                    <span className="text-[10px] uppercase tracking-wide text-neutral-500 block">{CALCULOS[calcPresupuesto].etiqueta} presupuesto</span>
                    <span className="font-bold text-[color:var(--accent-from)]">{dinero(CALCULOS[calcPresupuesto].fn(campanias.map((c) => aGTQ(c.presupuesto, c.moneda, tc))), 'GTQ')}</span>
                  </CalcDropdown>
                </td>
                <td className="px-4 py-2.5 whitespace-nowrap">
                  <CalcDropdown calculo={calcLeads} setCalculo={setCalcLeads}>
                    <span className="text-[10px] uppercase tracking-wide text-neutral-500 block">{CALCULOS[calcLeads].etiqueta} leads</span>
                    <span className="font-bold text-[color:var(--accent-from)]">{Math.round(CALCULOS[calcLeads].fn(campanias.map((c) => c.leads || 0))).toLocaleString('es-GT')}</span>
                  </CalcDropdown>
                </td>
                <td colSpan={4} />
              </tr>
            )}
          >
            {campanias.map((c) => (
              <Fila key={c.id} onClick={puedeEditar ? () => { setError(null); setCampania({ ...c, fechaInicio: fechaInput(c.fechaInicio), fechaFin: fechaInput(c.fechaFin) }); } : undefined}>
                <Celda className="font-semibold">{c.nombre}</Celda>
                <Celda>{dinero(c.presupuesto, c.moneda)}</Celda>
                <Celda>{c.leads}</Celda>
                <Celda>{fechaCorta(c.fechaInicio)}</Celda>
                <Celda>{c.fechaFin ? fechaCorta(c.fechaFin) : '—'}</Celda>
                <Celda><Badge clase={ESTADOS_CAMP[c.estado]}>{c.estado}</Badge></Celda>
                <Celda>{puedeEditar && <BotonesFila onEditar={() => { setError(null); setCampania({ ...c, fechaInicio: fechaInput(c.fechaInicio), fechaFin: fechaInput(c.fechaFin) }); }} onEliminar={() => setEliminandoCamp(c)} />}</Celda>
              </Fila>
            ))}
          </Tabla>
        </div>
      )}

      {/* D) KPIs de inversión */}
      <h2 className="!text-xl mb-3">Eficiencia de pauta</h2>
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3 mb-6">
        <KpiCard titulo="Inversión en pauta" valor={m(pautaTotal)} sub={usd(pautaTotal)} />
        <KpiCard titulo="Peso de inversión" valor={`${n1(peso)}%`} color={colMenor(peso, 10, 15)} progreso={peso} />
        <KpiCard titulo="CPM" valor={m(cpm)} color={colMenor(cpm, 6, 10)} sub="Costo por mensaje" />
        <KpiCard titulo="CPP" valor={m(cpp)} color={colMenor(cpp, 60, 100)} sub="Costo por pedido" />
        <KpiCard titulo="CAC" valor={m(cac)} color={colMenor(cac, 70, 120)} sub="Costo por cliente" />
        <KpiCard titulo="ROAS" valor={`${n1(roas)}X`} color={colMayor(roas, 4, 2)} sub="Retorno de pauta" />
      </div>

      {/* E) Tabla de costos */}
      <div className="flex items-center justify-between mb-3">
        <h2 className="!text-xl">Costos</h2>
        {puedeEditar && <button className="boton-secundario !py-1.5 text-sm" onClick={() => { setError(null); setCosto(costoVacio(p.id, p.empresaId, moneda)); }}>+ Costo</button>}
      </div>
      {costos.length === 0 ? <Vacio>Sin costos registrados para esta pauta.</Vacio> : (
        <Tabla
          columnas={['Descripción', 'Tipo', 'Monto', 'Periodicidad', '']}
          pie={(
            <tr>
              <td className="px-4 py-2.5 text-right text-neutral-500 whitespace-nowrap">{costos.length} {costos.length === 1 ? 'costo' : 'costos'}</td>
              <td />
              <td className="px-4 py-2.5 font-bold text-[color:var(--accent-from)] whitespace-nowrap">{dinero(costos.reduce((s, c) => s + aGTQ(c.monto, c.moneda, tc), 0), 'GTQ')}</td>
              <td colSpan={2} />
            </tr>
          )}
        >
          {costos.map((c) => {
            const editarCosto = c.origen === 'costo' ? () => { setError(null); setCosto({ ...c.raw, fecha: fechaInput(c.raw.fecha) }); } : undefined;
            return (
              <Fila key={c.key} onClick={puedeEditar ? editarCosto : undefined}>
                <Celda className="font-semibold">{c.descripcion}</Celda>
                <Celda>{c.tipo || '—'}</Celda>
                <Celda>{dinero(c.monto, c.moneda)}</Celda>
                <Celda>{c.periodicidad}</Celda>
                <Celda>{puedeEditar && c.origen === 'costo' && <BotonesFila onEditar={editarCosto} onEliminar={() => setEliminandoCosto(c.raw)} />}</Celda>
              </Fila>
            );
          })}
        </Tabla>
      )}

      {/* F) Resumen financiero (lógica fiscal GT) */}
      <div className="flex items-center justify-between mb-3 mt-6">
        <h2 className="!text-xl">Resumen financiero</h2>
        <button
          type="button"
          role="switch"
          aria-checked={conImpuestos}
          onClick={() => setConImpuestos((v) => !v)}
          className="inline-flex items-center gap-2.5 text-sm text-neutral-600 dark:text-neutral-300"
        >
          <span className={`relative inline-flex h-5 w-9 items-center rounded-full transition ${conImpuestos ? 'bg-[color:var(--accent-from)]' : 'bg-neutral-300 dark:bg-neutral-700'}`}>
            <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${conImpuestos ? 'translate-x-4' : 'translate-x-0.5'}`} />
          </span>
          Impuestos
        </button>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3 mb-6">
        <KpiCard titulo="Comisión" valor={dinero(comisionMostrada, 'GTQ')} sub={conImpuestos ? 'Con IVA' : 'Sin IVA'} />
        <KpiCard titulo="Costos" valor={`−${dinero(costosDirectos, 'GTQ')}`} sub="Costos directos" />
        <KpiCard titulo="IVA" valor={finIva ? `−${dinero(finIva, 'GTQ')}` : dinero(0, 'GTQ')} sub="12% incluido" />
        <KpiCard titulo="ISR" valor={finIsr ? `−${dinero(finIsr, 'GTQ')}` : dinero(0, 'GTQ')} sub="5% s/ base" />
        <KpiCard destacado titulo="Ganancia" valor={dinero(finGanancia, 'GTQ')} sub="Utilidad neta" color={finGanancia >= 0 ? VERDE : ROJO} />
        <KpiCard titulo="ROI" valor={finRoi === null ? '—' : `${finRoi.toFixed(1)}%`} sub="Retorno sobre la inversión" color={finRoi === null ? undefined : colorROI(finRoi)} />
      </div>

      {/* Modal editar pauta */}
      <Modal abierto={!!editPauta} titulo="Editar pauta" onCerrar={() => setEditPauta(null)} ancho="max-w-xl">
        {editPauta && (
          <form onSubmit={(e) => { e.preventDefault(); guardarPauta.mutate(editPauta); }} className="space-y-3">
            <ErrorAviso error={error} />
            <Campo etiqueta="Nombre de la pauta">
              <input className="campo" value={editPauta.nombre} onChange={(e) => setEditPauta({ ...editPauta, nombre: e.target.value })} required />
            </Campo>
            <div className="grid grid-cols-2 gap-3">
              <Campo etiqueta="Mes">
                <select className="campo" value={editPauta.mes} onChange={(e) => setEditPauta({ ...editPauta, mes: Number(e.target.value) })}>
                  {MESES_LARGOS.map((mm, i) => <option key={i} value={i + 1}>{mm}</option>)}
                </select>
              </Campo>
              <Campo etiqueta="Año"><input type="number" className="campo" value={editPauta.anio} onChange={(e) => setEditPauta({ ...editPauta, anio: Number(e.target.value) })} /></Campo>
              <Campo etiqueta="Leads">
                <input type="number" className="campo bg-neutral-100 dark:bg-neutral-800 text-neutral-500 cursor-not-allowed" value={editPauta.leads ?? 0} readOnly disabled />
                <p className="text-[11px] text-neutral-500 mt-1">Suma automática de leads de campañas asociadas</p>
              </Campo>
              <Campo etiqueta="Pedidos"><input type="number" min="0" className="campo" value={editPauta.pedidos} onChange={(e) => setEditPauta({ ...editPauta, pedidos: e.target.value })} /></Campo>
              <Campo etiqueta="Ventas"><input type="number" step="0.01" min="0" className="campo" value={editPauta.ventas} onChange={(e) => setEditPauta({ ...editPauta, ventas: e.target.value })} /></Campo>
              <Campo etiqueta="Meta"><input type="number" step="0.01" min="0" className="campo" value={editPauta.meta} onChange={(e) => setEditPauta({ ...editPauta, meta: e.target.value })} /></Campo>
              <Campo etiqueta="Moneda">
                <select className="campo" value={editPauta.moneda} onChange={(e) => setEditPauta({ ...editPauta, moneda: e.target.value })}><option value="GTQ">GTQ</option><option value="USD">USD</option></select>
              </Campo>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="boton-secundario" onClick={() => setEditPauta(null)}>Cancelar</button>
              <button className="boton" disabled={guardarPauta.isPending}>Guardar</button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal crear/editar campaña */}
      <Modal abierto={!!campania} titulo={campania?.id ? 'Editar campaña' : 'Nueva campaña'} onCerrar={() => setCampania(null)} ancho="max-w-xl">
        {campania && (
          <form onSubmit={(e) => { e.preventDefault(); guardarCampania.mutate(campania); }} className="space-y-3">
            <ErrorAviso error={error} />
            <Campo etiqueta="Nombre de la campaña">
              <input className="campo" value={campania.nombre} onChange={(e) => setCampania({ ...campania, nombre: e.target.value })} required />
            </Campo>
            <div className="grid grid-cols-2 gap-3">
              <Campo etiqueta="Presupuesto"><input type="number" step="0.01" min="0" className="campo" value={campania.presupuesto} onChange={(e) => setCampania({ ...campania, presupuesto: e.target.value })} required /></Campo>
              <Campo etiqueta="Moneda">
                <select className="campo" value={campania.moneda} onChange={(e) => setCampania({ ...campania, moneda: e.target.value })}><option value="GTQ">GTQ</option><option value="USD">USD</option></select>
              </Campo>
              <Campo etiqueta="Leads"><input type="number" min="0" className="campo" value={campania.leads} onChange={(e) => setCampania({ ...campania, leads: e.target.value })} /></Campo>
              <Campo etiqueta="Estado">
                <select className="campo" value={campania.estado} onChange={(e) => setCampania({ ...campania, estado: e.target.value })}>
                  <option value="ACTIVA">Activa</option><option value="PAUSADA">Pausada</option><option value="FINALIZADA">Finalizada</option>
                </select>
              </Campo>
              <Campo etiqueta="Fecha inicio"><input type="date" className="campo" value={campania.fechaInicio} onChange={(e) => setCampania({ ...campania, fechaInicio: e.target.value })} required /></Campo>
              <Campo etiqueta="Fecha fin (opcional)"><input type="date" className="campo" value={campania.fechaFin || ''} onChange={(e) => setCampania({ ...campania, fechaFin: e.target.value })} /></Campo>
            </div>
            <div className="flex justify-between gap-2 pt-2">
              {campania.id ? <button type="button" className="text-red-500 text-sm hover:underline" onClick={() => { setEliminandoCamp(campania); setCampania(null); }}>Eliminar</button> : <span />}
              <div className="flex gap-2">
                <button type="button" className="boton-secundario" onClick={() => setCampania(null)}>Cancelar</button>
                <button className="boton" disabled={guardarCampania.isPending}>Guardar</button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      <Confirmar
        abierto={eliminandoPauta}
        mensaje={`Se enviará la pauta "${p.nombre}" a la papelera.`}
        onCerrar={() => setEliminandoPauta(false)}
        onConfirmar={() => borrarPauta.mutate()}
        pendiente={borrarPauta.isPending}
      />
      <Confirmar
        abierto={!!eliminandoCamp}
        mensaje={eliminandoCamp ? `Se enviará la campaña "${eliminandoCamp.nombre}" a la papelera.` : ''}
        onCerrar={() => setEliminandoCamp(null)}
        onConfirmar={() => borrarCampania.mutate(eliminandoCamp.id)}
        pendiente={borrarCampania.isPending}
      />

      {/* Modal crear/editar costo de la pauta */}
      <Modal abierto={!!costo} titulo={costo?.id ? 'Editar costo' : 'Nuevo costo'} onCerrar={() => setCosto(null)} ancho="max-w-xl">
        {costo && (
          <form onSubmit={(e) => { e.preventDefault(); guardarCosto.mutate(costo); }} className="space-y-3">
            <ErrorAviso error={error} />
            <Campo etiqueta="Descripción">
              <input className="campo" value={costo.descripcion} onChange={(e) => setCosto({ ...costo, descripcion: e.target.value })} required />
            </Campo>
            <Campo etiqueta="Pauta">
              <input className="campo" value={`${p.nombre} · ${MESES_LARGOS[p.mes - 1]} ${p.anio}`} disabled />
            </Campo>
            <div className="grid grid-cols-2 gap-3">
              <Campo etiqueta="Monto"><input type="number" step="0.01" min="0" className="campo" value={costo.monto} onChange={(e) => setCosto({ ...costo, monto: e.target.value })} required /></Campo>
              <Campo etiqueta="Moneda">
                <select className="campo" value={costo.moneda} onChange={(e) => setCosto({ ...costo, moneda: e.target.value })}><option value="GTQ">GTQ</option><option value="USD">USD</option></select>
              </Campo>
              <Campo etiqueta="Periodicidad">
                <select className="campo" value={costo.periodicidad} onChange={(e) => setCosto({ ...costo, periodicidad: e.target.value })}>
                  <option value="UNICA">Única</option><option value="MENSUAL">Mensual</option><option value="ANUAL">Anual</option>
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

// Ícono de impresora (line-icon, igual al del detalle de Proyecto)
function IconoImpresora() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 9V2h12v7" />
      <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
      <rect x="6" y="14" width="12" height="8" rx="1" />
    </svg>
  );
}
