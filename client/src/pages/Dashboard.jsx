import { useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ComposedChart, Area, Line, Bar, BarChart, PieChart, Pie, Cell, LabelList, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, CartesianGrid } from 'recharts';
import { api } from '../api/client';
import { useEmpresa } from '../context/EmpresaContext';
import { useTema } from '../context/TemaContext';
import { dinero, dineroCorto, MESES } from '../utils/formato';
import { Titulo } from '../components/ui/Basicos';
import ClienteCombobox from '../components/ClienteCombobox';
import { DollarSign, Clock, RefreshCw, TrendingUp, ArrowUpDown, Shield, Users, Calendar } from 'lucide-react';

const VERDE = '#22c55e', ROJO = '#ef4444';

const MESES_LARGOS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const pad = (n) => String(n).padStart(2, '0');

// Colores consistentes con la trayectoria: naranja recurrente, azul proyecto, verde lima variable
const COLOR_RECURRENTE = '#C84D19'; // naranja Toro
const COLOR_PROYECTO = '#3b82f6';
const COLOR_VARIABLE = '#84cc16'; // verde lima (consistente con Trayectoria mensual)
// Tooltip premium compartido por las gráficas: tarjeta superficie + sombra flotante.
const CLASE_TOOLTIP = 'rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white/95 dark:bg-neutral-900/95 backdrop-blur-sm shadow-flotante px-3 py-2 text-xs';
const Swatch = ({ color }) => <span className="inline-block w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: color }} />;

// Trayectoria: todas las series del mes con su color y monto.
function TooltipTrayectoria({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const orden = ['Recurrente', 'Proyecto', 'Variable', 'Utilidad'];
  const items = payload.slice().sort((a, b) => orden.indexOf(a.name) - orden.indexOf(b.name));
  return (
    <div className={CLASE_TOOLTIP}>
      <div className="font-semibold mb-1.5">{label}</div>
      {items.map((it) => (
        <div key={it.name} className="flex items-center justify-between gap-5">
          <span className="flex items-center gap-1.5"><Swatch color={it.color} />{it.name}</span>
          <span className="font-semibold tabular-nums">{dinero(it.value)}</span>
        </div>
      ))}
    </div>
  );
}

// Dona de composición: las 3 categorías con monto y % + total.
function TooltipComposicion({ active, comp, pct }) {
  if (!active || !comp) return null;
  const filas = [
    { nombre: 'Recurrente', valor: comp.recurrente, color: COLOR_RECURRENTE },
    { nombre: 'Proyecto', valor: comp.proyecto, color: COLOR_PROYECTO },
    { nombre: 'Variable', valor: comp.variable, color: COLOR_VARIABLE },
  ];
  return (
    <div className={CLASE_TOOLTIP}>
      {filas.map((f) => (
        <div key={f.nombre} className="flex items-center justify-between gap-5">
          <span className="flex items-center gap-1.5"><Swatch color={f.color} />{f.nombre}</span>
          <span className="font-semibold tabular-nums">{dinero(f.valor)} ({pct(f.valor)}%)</span>
        </div>
      ))}
      <div className="flex items-center justify-between gap-5 mt-1 pt-1 border-t border-neutral-200 dark:border-neutral-700">
        <span className="text-neutral-500">Total</span>
        <span className="font-bold tabular-nums">{dinero(comp.total)}</span>
      </div>
    </div>
  );
}

// Utilidad por proyecto: nombre, cliente y monto con color de signo.
function TooltipUtilidad({ active, payload }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className={CLASE_TOOLTIP}>
      <div className="font-semibold">{p.nombre}</div>
      {p.cliente && <div className="text-neutral-500">{p.cliente}</div>}
      <div className="mt-1 font-bold tabular-nums" style={{ color: p.utilidad >= 0 ? VERDE : ROJO }}>{dinero(p.utilidad)}</div>
    </div>
  );
}

function KPI({ titulo, valor, sub, Icono, color }) {
  return (
    <div className="tarjeta kpi-card relative">
      {Icono && <Icono size={20} className="absolute top-4 right-4" style={{ color }} />}
      <div className="text-xs text-neutral-500 mb-1 pr-10 min-h-[2rem]">{titulo}</div>
      <div className="text-xl sm:text-2xl font-extrabold tracking-tight tabular-nums">{valor}</div>
      {sub && <div className="text-[11px] text-neutral-500 mt-0.5">{sub}</div>}
    </div>
  );
}

// Barra de carga (placeholder con shimmer). Respeta prefers-reduced-motion.
const Barra = ({ className = '' }) => (
  <div className={`animate-pulse motion-reduce:animate-none rounded bg-neutral-200 dark:bg-neutral-800 ${className}`} />
);

// Skeleton que replica el layout real (8 KPIs + 3 gráficas) para que el contenido
// no salte al llegar los datos.
function DashboardSkeleton() {
  return (
    <div aria-busy="true">
      <span className="sr-only">Cargando datos del dashboard…</span>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 mb-6">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="tarjeta">
            <Barra className="h-3 w-2/3" />
            <Barra className="h-6 w-1/2 mt-3" />
          </div>
        ))}
      </div>
      <div className="tarjeta mb-4">
        <Barra className="h-4 w-48 mb-4" />
        <Barra className="h-[300px] w-full" />
      </div>
      <div className="grid lg:grid-cols-2 gap-4 mb-4">
        {[0, 1].map((i) => (
          <div key={i} className="tarjeta">
            <Barra className="h-4 w-40 mb-4" />
            <Barra className="h-[260px] w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

// Estado de error: no deja la página colgada ni en blanco si falla la carga.
function DashboardError({ onReintentar }) {
  return (
    <div className="tarjeta flex flex-col items-center justify-center text-center gap-3 py-12">
      <p className="text-sm text-neutral-500">No se pudieron cargar los datos del dashboard. Revisa tu conexión e inténtalo de nuevo.</p>
      <button className="boton" onClick={onReintentar}>Reintentar</button>
    </div>
  );
}

// Rango de fechas personalizado: control secundario detrás de un popover, para no
// ocupar espacio permanente con inputs vacíos. Mes/Año es el control principal.
function RangoPersonalizado({ desde, hasta, onAplicar, onLimpiar }) {
  const [abierto, setAbierto] = useState(false);
  const [d, setD] = useState(desde);
  const [h, setH] = useState(hasta);
  const ref = useRef(null);
  const activo = !!(desde || hasta);

  useEffect(() => { setD(desde); setH(hasta); }, [desde, hasta]);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e) => { if (ref.current && !ref.current.contains(e.target)) setAbierto(false); };
    const esc = (e) => e.key === 'Escape' && setAbierto(false);
    window.addEventListener('mousedown', fuera);
    window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('mousedown', fuera); window.removeEventListener('keydown', esc); };
  }, [abierto]);

  // Formato compacto sin desfase de timezone (parsea el string YYYY-MM-DD directo)
  const fmt = (s) => { if (!s) return '…'; const [y, m, dd] = s.split('-').map(Number); return `${dd} ${MESES[m - 1]} ${y}`; };

  return (
    <div className="relative inline-block" ref={ref}>
      {activo ? (
        <span className="inline-flex items-center gap-2 rounded-xl border border-[color:var(--accent-from)]/40 bg-[color:var(--accent-from)]/10 px-3 py-2 text-sm">
          <button type="button" className="font-medium hover:opacity-80 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--accent-from)]" onClick={() => setAbierto((v) => !v)}>{fmt(desde)} – {fmt(hasta)}</button>
          <button type="button" title="Limpiar rango" aria-label="Limpiar rango" className="text-neutral-500 hover:text-red-500 leading-none rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--accent-from)]" onClick={onLimpiar}>✕</button>
        </span>
      ) : (
        <button type="button" className="boton-secundario text-sm inline-flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--accent-from)]" onClick={() => setAbierto((v) => !v)}>
          <Calendar size={16} /> Rango personalizado
        </button>
      )}
      {abierto && (
        <div className="absolute right-0 z-20 mt-1 w-64 rounded-2xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 shadow-flotante p-3 space-y-2">
          <div>
            <label className="etiqueta">Desde</label>
            <input type="date" className="campo text-sm" value={d} onChange={(e) => setD(e.target.value)} />
          </div>
          <div>
            <label className="etiqueta">Hasta</label>
            <input type="date" className="campo text-sm" value={h} onChange={(e) => setH(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" className="boton-secundario !py-1.5 text-sm" onClick={() => { setD(''); setH(''); onLimpiar(); setAbierto(false); }}>Limpiar</button>
            <button type="button" className="boton !py-1.5 text-sm" onClick={() => { onAplicar(d, h); setAbierto(false); }}>Aplicar</button>
          </div>
        </div>
      )}
    </div>
  );
}

// Filtros persistidos entre navegación; la 1ª vez (sin guardado) usa mes/año actuales
const CLAVE_FILTROS = 'dashboard-filtros';
const filtrosGuardados = () => {
  try { return JSON.parse(localStorage.getItem(CLAVE_FILTROS) || 'null'); } catch { return null; }
};

export default function Dashboard() {
  const { filtro } = useEmpresa();
  const { oscuro } = useTema();
  const qc = useQueryClient();
  const reintentar = () => ['kpis', 'trayectoria', 'composicion', 'utilidad-periodo']
    .forEach((key) => qc.invalidateQueries({ queryKey: [key] }));
  const anioActual = new Date().getFullYear();
  const mesActual = String(new Date().getMonth()); // '0'..'11'

  // Filtros del dashboard (persistentes). `??` preserva '' guardado (Personalizado / Todo el año)
  const guardado = filtrosGuardados();
  const [clienteId, setClienteId] = useState(guardado?.clienteId ?? '');
  const [anio, setAnio] = useState(guardado?.anio ?? anioActual); // '' = Personalizado
  const [mes, setMes] = useState(guardado?.mes ?? mesActual); // '' = todo el año; '0'..'11'
  const [desde, setDesde] = useState(guardado?.desde ?? '');
  const [hasta, setHasta] = useState(guardado?.hasta ?? '');

  // Persistir cada cambio para que los filtros sobrevivan a la navegación
  useEffect(() => {
    localStorage.setItem(CLAVE_FILTROS, JSON.stringify({ clienteId, anio, mes, desde, hasta }));
  }, [clienteId, anio, mes, desde, hasta]);

  const { data: clientes = [] } = useQuery({
    queryKey: ['clientes', filtro],
    queryFn: () => api.get('/clientes', { params: filtro }).then((r) => r.data),
  });
  const clientesActivos = clientes.filter((c) => c.activo);

  const { data: anios = [] } = useQuery({
    queryKey: ['anios'],
    queryFn: () => api.get('/reportes/anios').then((r) => r.data),
  });

  // Si cambia la empresa y el cliente elegido ya no pertenece, se limpia
  useEffect(() => {
    if (clienteId && !clientesActivos.some((c) => c.id === Number(clienteId))) setClienteId('');
  }, [clienteId, clientesActivos]);

  // Período efectivo (desde/hasta) que se envía al backend
  const periodo = () => {
    if (desde || hasta) return { desde: desde || undefined, hasta: hasta || undefined };
    if (anio === '') return {}; // Personalizado sin rango → sin filtro de fecha
    if (mes !== '') {
      const m = Number(mes);
      const ultimo = new Date(anio, m + 1, 0).getDate();
      return { desde: `${anio}-${pad(m + 1)}-01`, hasta: `${anio}-${pad(m + 1)}-${pad(ultimo)}` };
    }
    return { desde: `${anio}-01-01`, hasta: `${anio}-12-31` };
  };

  // Al fijar un rango, sincroniza el selector de año
  const cambiarRango = (nuevoDesde, nuevoHasta) => {
    setDesde(nuevoDesde);
    setHasta(nuevoHasta);
    if (nuevoDesde && nuevoHasta) {
      const y1 = new Date(nuevoDesde).getFullYear();
      const y2 = new Date(nuevoHasta).getFullYear();
      setAnio(y1 === y2 ? y1 : ''); // mismo año → ese año; varios → Personalizado
      setMes('');
    }
  };
  const cambiarAnio = (v) => { setAnio(v === '' ? '' : Number(v)); setDesde(''); setHasta(''); };
  const cambiarMes = (v) => { setMes(v); setDesde(''); setHasta(''); };

  const per = periodo();
  const base = { ...filtro, ...(clienteId ? { clienteId } : {}) };
  const anioGrafica = anio || (per.hasta ? new Date(per.hasta).getFullYear() : anioActual);

  const { data: k, isLoading, isError } = useQuery({
    queryKey: ['kpis', base, per],
    queryFn: () => api.get('/reportes/kpis', { params: { ...base, ...per } }).then((r) => r.data),
  });
  const { data: trayectoria = [] } = useQuery({
    queryKey: ['trayectoria', base, anioGrafica],
    queryFn: () => api.get('/reportes/trayectoria', { params: { ...base, anio: anioGrafica } }).then((r) => r.data),
  });
  const { data: composicion } = useQuery({
    queryKey: ['composicion', base, per],
    queryFn: () => api.get('/reportes/composicion', { params: { ...base, ...per } }).then((r) => r.data),
  });
  const { data: utilidadPeriodo = [] } = useQuery({
    queryKey: ['utilidad-periodo', base, per],
    queryFn: () => api.get('/reportes/utilidad-periodo', { params: { ...base, ...per } }).then((r) => r.data),
  });

  // Composición del ingreso del período (dona)
  const comp = composicion || { recurrente: 0, proyecto: 0, variable: 0, total: 0 };
  const datosComp = [
    { nombre: 'Recurrente', valor: comp.recurrente, color: COLOR_RECURRENTE },
    { nombre: 'Proyecto', valor: comp.proyecto, color: COLOR_PROYECTO },
    { nombre: 'Variable', valor: comp.variable, color: COLOR_VARIABLE },
  ].filter((d) => d.valor > 0);
  const pct = (v) => (comp.total > 0 ? Math.round((v / comp.total) * 100) : 0);

  // Utilidad neta por proyecto (barras horizontales, ya viene ordenada de mayor a menor)
  const datosUtil = utilidadPeriodo.map((p) => ({ nombre: p.nombre, cliente: p.cliente, utilidad: p.utilidadNeta }));
  const altoUtil = Math.max(220, datosUtil.length * 46 + 40);

  const selectClase = 'campo !w-auto text-sm';

  // Estética de las gráficas según el tema (cromo tenue, datos vibrantes).
  const SUP = oscuro ? '#1f1214' : '#ffffff';        // superficie (relleno de los puntos = "relieve")
  const EJE = oscuro ? '#a3a3a3' : '#94a3b8';        // ticks de ejes
  const GRID = oscuro ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.06)';
  const sinMovimiento = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const animar = !sinMovimiento;

  return (
    <div>
      <Titulo>Dashboard</Titulo>

      {/* Filtros */}
      <div className="flex flex-wrap items-end gap-3 mb-6">
        <div>
          <label className="etiqueta">Cliente</label>
          <ClienteCombobox clientes={clientesActivos} value={clienteId} onChange={setClienteId} />
        </div>
        <div className="flex-1" />
        <div>
          <label className="etiqueta">Año</label>
          <select className={selectClase} value={anio} onChange={(e) => cambiarAnio(e.target.value)}>
            {anio === '' && <option value="">Personalizado</option>}
            {anios.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        <div>
          <label className="etiqueta">Mes</label>
          <select className={selectClase} value={mes} onChange={(e) => cambiarMes(e.target.value)} disabled={anio === ''}>
            <option value="">Todo el año</option>
            {MESES_LARGOS.map((nombre, i) => <option key={i} value={i}>{nombre}</option>)}
          </select>
        </div>
        <RangoPersonalizado
          desde={desde}
          hasta={hasta}
          onAplicar={(d, h) => cambiarRango(d, h)}
          onLimpiar={() => { setDesde(''); setHasta(''); setAnio(anioActual); setMes(''); }}
        />
      </div>

      {isError ? <DashboardError onReintentar={reintentar} /> : (isLoading || !k) ? <DashboardSkeleton /> : (
        <>
          {/* KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 mb-6">
            <KPI titulo="Facturación cobrada" valor={dinero(k.facturacionTotal)} Icono={DollarSign} color={VERDE} />
            <KPI titulo="Facturas por cobrar" valor={dinero(k.facturasPorCobrar)} sub="pendiente + enviada + vencida" Icono={Clock} color="#f97316" />
            <KPI titulo="Pagos recibidos (histórico)" valor={dinero(k.ingresoAcumulado)} Icono={DollarSign} color={VERDE} />
            <KPI titulo="Clientes activos" valor={k.clientesActivos} Icono={Users} color="#14b8a6" />
            <KPI titulo="Ingreso recurrente" valor={`${dinero(k.ingresosRecurrentes)}/mes`} sub="piso firme" Icono={RefreshCw} color="#3b82f6" />
            <KPI titulo="Proyección anual" valor={dinero(k.utilidadNeta)} sub="ingreso − impuestos − costos (año completo)" Icono={TrendingUp} color={k.utilidadNeta >= 0 ? VERDE : ROJO} />
            <KPI titulo="Flujo de efectivo" valor={dinero(k.cajaDisponible)} sub={k.umbralCaja ? `umbral ${dinero(k.umbralCaja)}` : null} Icono={ArrowUpDown} color={k.cajaDisponible >= 0 ? VERDE : ROJO} />
            <KPI titulo="Meses de colchón" valor={k.mesesColchon ?? '—'} sub={k.fijosMensuales ? `fijos ${dinero(k.fijosMensuales)}/mes` : 'sin costos fijos'} Icono={Shield} color="#0ea5e9" />
          </div>

          {/* Trayectoria mensual */}
          <div className="tarjeta mb-4">
            <div className="flex items-baseline justify-between mb-2">
              <h2 className="!text-xl">Trayectoria mensual {anioGrafica}</h2>
              <span className="text-xs text-neutral-500">Recurrente = piso firme · Proyecto = temporal · la curva cae al terminar proyectos</span>
            </div>
            <ResponsiveContainer width="100%" height={340}>
              <ComposedChart
                data={trayectoria.map((m) => ({
                  nombre: MESES[m.mes - 1],
                  Recurrente: m.ingresoRecurrente,
                  Proyecto: m.ingresoProyecto,
                  Variable: m.ingresoVariable || 0,
                  Utilidad: m.utilidad,
                }))}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="gradRecurrente" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={COLOR_RECURRENTE} stopOpacity={0.5} />
                    <stop offset="100%" stopColor={COLOR_RECURRENTE} stopOpacity={0.04} />
                  </linearGradient>
                  <linearGradient id="gradProyecto" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={COLOR_PROYECTO} stopOpacity={0.42} />
                    <stop offset="100%" stopColor={COLOR_PROYECTO} stopOpacity={0.03} />
                  </linearGradient>
                  <linearGradient id="gradVariable" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={COLOR_VARIABLE} stopOpacity={0.95} />
                    <stop offset="100%" stopColor={COLOR_VARIABLE} stopOpacity={0.5} />
                  </linearGradient>
                  <filter id="glowUtilidad" x="-20%" y="-50%" width="140%" height="200%">
                    <feDropShadow dx="0" dy="2" stdDeviation="5" floodColor={VERDE} floodOpacity="0.55" />
                  </filter>
                </defs>
                <CartesianGrid stroke={GRID} strokeDasharray="2 5" vertical={false} />
                <XAxis dataKey="nombre" tick={{ fontSize: 11, fill: EJE }} axisLine={false} tickLine={false} dy={4} />
                <YAxis tickFormatter={(v) => dineroCorto(v)} tick={{ fontSize: 11, fill: EJE }} axisLine={false} tickLine={false} width={64} />
                <Tooltip content={<TooltipTrayectoria />} cursor={{ stroke: EJE, strokeWidth: 1, strokeDasharray: '3 3' }} />
                {/* El color de la serie va en el ícono; el texto queda neutro para pasar AA en ambos temas */}
                <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" iconSize={9} formatter={(v) => <span className="text-neutral-600 dark:text-neutral-300">{v}</span>} />
                <Area type="monotone" dataKey="Recurrente" stackId="ingreso" stroke={COLOR_RECURRENTE} strokeWidth={2} fill="url(#gradRecurrente)" activeDot={{ r: 4, fill: SUP, stroke: COLOR_RECURRENTE, strokeWidth: 2 }} isAnimationActive={animar} animationDuration={700} animationEasing="ease-out" />
                <Area type="monotone" dataKey="Proyecto" stackId="ingreso" stroke={COLOR_PROYECTO} strokeWidth={2} fill="url(#gradProyecto)" activeDot={{ r: 4, fill: SUP, stroke: COLOR_PROYECTO, strokeWidth: 2 }} isAnimationActive={animar} animationDuration={700} animationEasing="ease-out" />
                <Bar dataKey="Variable" fill="url(#gradVariable)" radius={[4, 4, 0, 0]} barSize={14} isAnimationActive={animar} animationDuration={700} animationEasing="ease-out" />
                <Line type="monotone" dataKey="Utilidad" stroke={VERDE} strokeWidth={2.5} filter="url(#glowUtilidad)" dot={{ r: 3, fill: SUP, stroke: VERDE, strokeWidth: 2 }} activeDot={{ r: 5, fill: SUP, stroke: VERDE, strokeWidth: 2.5 }} isAnimationActive={animar} animationDuration={700} animationEasing="ease-out" />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          {/* Composición del ingreso + Utilidad neta por proyecto */}
          <div className="grid lg:grid-cols-2 gap-4 mb-4">
            <div className="tarjeta">
              <div className="flex items-baseline justify-between mb-2">
                <h2 className="!text-xl">Composición del ingreso</h2>
                <span className="text-xs text-neutral-500">qué tan “piso firme” es el período</span>
              </div>
              {comp.total === 0 ? (
                <div className="h-[300px] flex items-center justify-center text-sm text-neutral-500">Sin ingresos en el período.</div>
              ) : (
                <>
                  <div className="relative">
                    <ResponsiveContainer width="100%" height={300}>
                      <PieChart>
                        <defs>
                          <linearGradient id="donaRecurrente" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#ff8a47" /><stop offset="100%" stopColor={COLOR_RECURRENTE} /></linearGradient>
                          <linearGradient id="donaProyecto" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#60a5fa" /><stop offset="100%" stopColor={COLOR_PROYECTO} /></linearGradient>
                          <linearGradient id="donaVariable" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#a3e635" /><stop offset="100%" stopColor={COLOR_VARIABLE} /></linearGradient>
                        </defs>
                        <Pie data={datosComp} dataKey="valor" nameKey="nombre" cx="50%" cy="50%" innerRadius={70} outerRadius={110} paddingAngle={2} stroke="none" isAnimationActive={animar} animationDuration={700}>
                          {datosComp.map((d) => <Cell key={d.nombre} fill={`url(#dona${d.nombre})`} />)}
                        </Pie>
                        <Tooltip content={<TooltipComposicion comp={comp} pct={pct} />} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                      <span className="text-[11px] text-neutral-500">Total</span>
                      <span className="text-lg font-bold tabular-nums">{dinero(comp.total)}</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap justify-center gap-x-5 gap-y-1 text-sm">
                    {datosComp.map((d) => (
                      <span key={d.nombre} className="flex items-center gap-1.5">
                        <span className="inline-block w-3 h-3 rounded-sm" style={{ background: d.color }} />
                        {d.nombre} <span className="font-semibold">{pct(d.valor)}%</span>
                      </span>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="tarjeta">
              <div className="flex items-baseline justify-between mb-2">
                <h2 className="!text-xl">Utilidad neta por proyecto</h2>
                <span className="text-xs text-neutral-500">tras costos directos, IVA, ISR y overhead</span>
              </div>
              {datosUtil.length === 0 ? (
                <div className="h-[300px] flex items-center justify-center text-sm text-neutral-500">Sin proyectos con actividad en el período.</div>
              ) : (
                <ResponsiveContainer width="100%" height={Math.min(altoUtil, 520)}>
                  <BarChart data={datosUtil} layout="vertical" margin={{ left: 12, right: 56, top: 4, bottom: 4 }}>
                    <defs>
                      <linearGradient id="barPos" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor="#ff8a47" /><stop offset="100%" stopColor={COLOR_RECURRENTE} /></linearGradient>
                      <linearGradient id="barNeg" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor="#f87171" /><stop offset="100%" stopColor={ROJO} /></linearGradient>
                    </defs>
                    <CartesianGrid stroke={GRID} strokeDasharray="2 5" horizontal={false} />
                    <XAxis type="number" tickFormatter={(v) => dineroCorto(v)} tick={{ fontSize: 11, fill: EJE }} axisLine={false} tickLine={false} />
                    <YAxis type="category" dataKey="nombre" width={130} tick={{ fontSize: 12, fill: EJE }} axisLine={false} tickLine={false} />
                    <Tooltip content={<TooltipUtilidad />} cursor={{ fill: EJE, opacity: 0.08 }} />
                    <Bar dataKey="utilidad" radius={[0, 5, 5, 0]} isAnimationActive={animar} animationDuration={700} animationEasing="ease-out">
                      {datosUtil.map((d, i) => <Cell key={i} fill={d.utilidad >= 0 ? 'url(#barPos)' : 'url(#barNeg)'} />)}
                      <LabelList dataKey="utilidad" position="right" formatter={(v) => dineroCorto(v)} style={{ fontSize: 11, fill: EJE, fontWeight: 600 }} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="text-sm text-neutral-500">
            Montos consolidados en GTQ (USD convertido al tipo de cambio configurado). Ver <Link to="/reportes" className="text-[color:var(--accent-from)] hover:underline">reportes detallados →</Link>
          </div>
        </>
      )}
    </div>
  );
}
