import { useEffect, useId, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ComposedChart, Area, Line, PieChart, Pie, Cell, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { api } from '../api/client';
import { dinero, dineroCorto, MESES } from '../utils/formato';
import { Titulo, Panel, Segmentado } from '../components/ui/Basicos';
import { Flotante } from '../components/ui/Capas';
import KpiCard, { Conteo } from '../components/ui/KpiCard';
import { useChartTheme, TooltipCard, Swatch } from '../components/charts';
import ClienteCombobox from '../components/ClienteCombobox';
import { Clock, RefreshCw, TrendingUp, ArrowUpDown, Shield, Users, Calendar, ArrowUpRight, ArrowRight, X } from 'lucide-react';

const MESES_LARGOS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const pad = (n) => String(n).padStart(2, '0');

// Series del ingreso con su color de marca (ver components/charts): recurrente =
// naranja (piso firme), proyecto = vino; la utilidad, en "éxito".
const coloresIngreso = (C) => ({ Recurrente: C.naranja, Proyecto: C.vino, Utilidad: C.exito });

// Formatos para el count-up (reciben el número intermedio de la animación)
const fDinero = (v) => dinero(v);
const fEntero = (v) => String(Math.round(v));

// Trayectoria: todas las series del mes con su color y monto.
function TooltipTrayectoria({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const orden = ['Recurrente', 'Proyecto', 'Utilidad'];
  const items = payload.slice().sort((a, b) => orden.indexOf(a.name) - orden.indexOf(b.name));
  return (
    <TooltipCard>
      <div className="font-semibold mb-1.5">{label}</div>
      {items.map((it) => (
        <div key={it.name} className="flex items-center justify-between gap-5">
          <span className="flex items-center gap-1.5 text-tg-muted"><Swatch color={it.color} />{it.name}</span>
          <span className="font-semibold tabular-nums">{dinero(it.value)}</span>
        </div>
      ))}
    </TooltipCard>
  );
}

// Dona de composición: las 3 categorías con monto y % + total.
function TooltipComposicion({ active, filas, comp, pct }) {
  if (!active || !comp) return null;
  return (
    <TooltipCard>
      {filas.map((f) => (
        <div key={f.nombre} className="flex items-center justify-between gap-5">
          <span className="flex items-center gap-1.5 text-tg-muted"><Swatch color={f.color} />{f.nombre}</span>
          <span className="font-semibold tabular-nums">{dinero(f.valor)} ({pct(f.valor)}%)</span>
        </div>
      ))}
      <div className="flex items-center justify-between gap-5 mt-1 pt-1 border-t border-tg-line">
        <span className="text-tg-muted">Total</span>
        <span className="font-semibold tabular-nums">{dinero(comp.total)}</span>
      </div>
    </TooltipCard>
  );
}

// Barra de carga (placeholder con shimmer). Respeta prefers-reduced-motion.
const Barra = ({ className = '' }) => (
  <div className={`animate-pulse motion-reduce:animate-none rounded-xl bg-tg-track ${className}`} />
);

// Skeleton que replica la composición real (panel principal + métricas + 3 gráficas)
// para que el contenido no salte al llegar los datos.
function DashboardSkeleton() {
  return (
    <div aria-busy="true" className="grid gap-3 lg:grid-cols-3">
      <span className="sr-only">Cargando datos del dashboard…</span>
      <div className="tarjeta min-h-[300px]">
        <Barra className="h-4 w-40" />
        <Barra className="h-12 w-3/4 mt-5" />
        <Barra className="h-10 w-full mt-8" />
        <Barra className="h-14 w-full mt-4" />
      </div>
      <div className="lg:col-span-2 grid grid-cols-1 min-[480px]:grid-cols-2 sm:grid-cols-3 gap-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="tarjeta tg-metrica">
            <Barra className="h-3 w-2/3" />
            <Barra className="h-7 w-1/2 mt-3" />
          </div>
        ))}
      </div>
      <div className="tarjeta lg:col-span-3">
        <Barra className="h-4 w-48 mb-4" />
        <Barra className="h-[280px] w-full" />
      </div>
    </div>
  );
}

// Estado de error: no deja la página colgada ni en blanco si falla la carga.
function DashboardError({ onReintentar }) {
  return (
    <div className="tarjeta flex flex-col items-center justify-center text-center gap-3 py-12">
      <p className="text-sm text-tg-muted">No se pudieron cargar los datos del dashboard. Revisa tu conexión e inténtalo de nuevo.</p>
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
  const id = useId();
  const activo = !!(desde || hasta);

  useEffect(() => { setD(desde); setH(hasta); }, [desde, hasta]);

  // Formato compacto sin desfase de timezone (parsea el string YYYY-MM-DD directo)
  const fmt = (s) => { if (!s) return '…'; const [y, m, dd] = s.split('-').map(Number); return `${dd} ${MESES[m - 1]} ${y}`; };

  return (
    <div className="relative inline-block" ref={ref}>
      {activo ? (
        <span className="inline-flex items-center gap-1 min-h-[40px] rounded-full border border-tg-accent/50 bg-tg-raised pl-4 pr-1 text-sm">
          <button type="button" className="font-medium hover:opacity-80" aria-haspopup="dialog" aria-expanded={abierto} aria-controls={abierto ? id : undefined} onClick={() => setAbierto((v) => !v)}>{fmt(desde)} – {fmt(hasta)}</button>
          <button type="button" title="Limpiar rango" aria-label="Limpiar rango" className="tg-icono-boton chico !w-8 !h-8" onClick={onLimpiar}><X className="!w-4 !h-4" /></button>
        </span>
      ) : (
        <button type="button" className="boton-secundario" onClick={() => setAbierto((v) => !v)} aria-haspopup="dialog" aria-expanded={abierto} aria-controls={abierto ? id : undefined}>
          <Calendar aria-hidden="true" /> Rango
        </button>
      )}
      {abierto && (
        <Flotante ancla={ref} id={id} role="dialog" etiqueta="Rango de fechas" alinear="fin" enfocar={false} onCerrar={() => setAbierto(false)} className="w-64 p-3 space-y-2">
          <div>
            <label className="etiqueta" htmlFor="rango-desde">Desde</label>
            <input id="rango-desde" autoFocus type="date" className="campo text-sm" value={d} onChange={(e) => setD(e.target.value)} />
          </div>
          <div>
            <label className="etiqueta" htmlFor="rango-hasta">Hasta</label>
            <input id="rango-hasta" type="date" className="campo text-sm" value={h} onChange={(e) => setH(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" className="boton-secundario" onClick={() => { setD(''); setH(''); onLimpiar(); setAbierto(false); }}>Limpiar</button>
            <button type="button" className="boton" onClick={() => { onAplicar(d, h); setAbierto(false); }}>Aplicar</button>
          </div>
        </Flotante>
      )}
    </div>
  );
}

// Filtros persistidos entre navegación; la 1ª vez (sin guardado) usa mes/año actuales
const CLAVE_FILTROS = 'dashboard-filtros';
const filtrosGuardados = () => {
  try { return JSON.parse(localStorage.getItem(CLAVE_FILTROS) || 'null'); } catch { return null; }
};

// `embebido`: dentro del Tablero (Fase 5, D12) va como sección «Por período»,
// con sus filtros, bajo los indicadores de hoy.
export default function Dashboard({ embebido = false }) {
  const { SUP, EJE, COLORES, grid, eje, cursor, anim } = useChartTheme();
  const COLOR = coloresIngreso(COLORES);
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
  // Último mes elegido, para volver a él al pasar de "Año" a "Mes" en el segmentado
  const ultimoMes = useRef(mes !== '' ? mes : mesActual);
  useEffect(() => { if (mes !== '') ultimoMes.current = mes; }, [mes]);

  // Persistir cada cambio para que los filtros sobrevivan a la navegación
  useEffect(() => {
    localStorage.setItem(CLAVE_FILTROS, JSON.stringify({ clienteId, anio, mes, desde, hasta }));
  }, [clienteId, anio, mes, desde, hasta]);

  const { data: clientes = [] } = useQuery({
    queryKey: ['clientes', {}],
    queryFn: () => api.get('/clientes').then((r) => r.data),
  });
  const clientesActivos = clientes.filter((c) => c.activo);

  const { data: anios = [] } = useQuery({
    queryKey: ['anios'],
    queryFn: () => api.get('/reportes/anios').then((r) => r.data),
  });

  // Si el cliente elegido ya no está activo (o se eliminó), se limpia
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
  // Segmentado Mes/Año: "Año" = todo el año (mes ''), "Mes" vuelve al último mes elegido
  const alcance = mes === '' ? 'anio' : 'mes';
  const cambiarAlcance = (v) => cambiarMes(v === 'anio' ? '' : ultimoMes.current);

  const per = periodo();
  const base = clienteId ? { clienteId } : {};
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

  // Composición del ingreso del período (dona + franja del panel principal)
  const comp = composicion || { recurrente: 0, proyecto: 0, total: 0 };
  const filasComp = [
    { nombre: 'Recurrente', valor: comp.recurrente, color: COLOR.Recurrente },
    { nombre: 'Proyecto', valor: comp.proyecto, color: COLOR.Proyecto },
  ];
  const datosComp = filasComp.filter((d) => d.valor > 0);
  const pct = (v) => (comp.total > 0 ? Math.round((v / comp.total) * 100) : 0);

  // Utilidad neta por proyecto (ya viene ordenada de mayor a menor)
  const datosUtil = utilidadPeriodo.map((p) => ({ nombre: p.nombre, cliente: p.cliente, utilidad: p.utilidadNeta }));
  const maxUtil = Math.max(1, ...datosUtil.map((d) => Math.abs(d.utilidad)));

  // Texto del período para el subtítulo de la vista
  const textoPeriodo = desde || hasta ? 'Rango personalizado'
    : anio === '' ? 'Todo el historial'
      : mes !== '' ? `${MESES_LARGOS[Number(mes)]} ${anio}` : `Año ${anio}`;

  const filtros = (
    <>
      <ClienteCombobox clientes={clientesActivos} value={clienteId} onChange={setClienteId} />
      <Segmentado
        etiqueta="Alcance del período"
        opciones={[{ valor: 'mes', etiqueta: 'Mes' }, { valor: 'anio', etiqueta: 'Año' }]}
        valor={alcance}
        onCambiar={cambiarAlcance}
        deshabilitado={anio === ''}
      />
      <select className="tg-pildora-select" aria-label="Año" value={anio} onChange={(e) => cambiarAnio(e.target.value)}>
        {anio === '' && <option value="">Personalizado</option>}
        {anios.map((y) => <option key={y} value={y}>{y}</option>)}
      </select>
      {mes !== '' && (
        <select className="tg-pildora-select" aria-label="Mes" value={mes} onChange={(e) => cambiarMes(e.target.value)} disabled={anio === ''}>
          {MESES_LARGOS.map((nombre, i) => <option key={i} value={i}>{nombre}</option>)}
        </select>
      )}
      <RangoPersonalizado
        desde={desde}
        hasta={hasta}
        onAplicar={(d, h) => cambiarRango(d, h)}
        onLimpiar={() => { setDesde(''); setHasta(''); setAnio(anioActual); setMes(''); }}
      />
    </>
  );

  return (
    <div>
      {embebido ? (
        <header className="flex flex-wrap items-end justify-between gap-3 mt-10 mb-4">
          <div className="min-w-0">
            <h2 className="!text-lg !font-semibold !leading-snug">Por período</h2>
            <p className="text-sm text-tg-muted">{textoPeriodo} · ingresos, cobros y salud financiera, consolidados en GTQ.</p>
          </div>
          <div className="tg-vista-acciones">{filtros}</div>
        </header>
      ) : (
        <Titulo descripcion={`${textoPeriodo} · ingresos, cobros y salud financiera, consolidados en GTQ.`} accion={filtros}>
          Dashboard
        </Titulo>
      )}

      {isError ? <DashboardError onReintentar={reintentar} /> : (isLoading || !k) ? <DashboardSkeleton /> : (
        <div className="grid gap-3 lg:grid-cols-3">
          {/* Panel principal: lo cobrado en el período, accesos y de dónde viene el ingreso */}
          <Panel
            titulo="Facturación cobrada"
            subtitulo="Cobrado en el período seleccionado"
            accion={<span className="tg-unidad">GTQ</span>}
            className="tg-entra flex flex-col"
            style={{ '--i': 0 }}
          >
            <div className="tg-cifra"><Conteo valor={k.facturacionTotal} formato={fDinero} /></div>
            <p className="mt-2 text-xs text-tg-muted">Histórico recibido: <strong className="font-semibold text-tg-ink">{dinero(k.ingresoAcumulado)}</strong></p>
            <div className="grid grid-cols-2 gap-2 mt-5 mb-4">
              <Link to="/facturas" className="boton whitespace-nowrap !px-3">Ver facturas <ArrowUpRight aria-hidden="true" /></Link>
              <Link to="/reportes" className="boton-secundario whitespace-nowrap !px-3">Reportes <ArrowRight aria-hidden="true" /></Link>
            </div>
            <div className="tg-flujos mt-auto" aria-label="Composición del ingreso del período">
              {filasComp.map((f) => (
                <div key={f.nombre}>
                  <span className="flex items-center gap-1.5"><Swatch color={f.color} />{f.nombre}</span>
                  <strong className="tabular-nums">{dineroCorto(f.valor)}</strong>
                </div>
              ))}
            </div>
          </Panel>

          {/* Métricas del período (los mismos KPIs reales de siempre) */}
          <div className="lg:col-span-2 grid grid-cols-1 min-[480px]:grid-cols-2 sm:grid-cols-3 gap-3 content-start">
            <KpiCard tono="vino" titulo="Facturas por cobrar" Icono={Clock} sub="pendiente + enviada + vencida"
              conteo={{ valor: k.facturasPorCobrar, formato: fDinero }} className="tg-entra" style={{ '--i': 1 }} />
            <KpiCard titulo="Ingreso recurrente" Icono={RefreshCw} sub="piso firme"
              conteo={{ valor: k.ingresosRecurrentes, formato: (v) => `${dinero(v)}/mes` }} className="tg-entra" style={{ '--i': 2 }} />
            <KpiCard titulo="Flujo de efectivo" Icono={ArrowUpDown} sub={k.umbralCaja ? `umbral ${dinero(k.umbralCaja)}` : null}
              color={k.cajaDisponible >= 0 ? undefined : 'var(--tg-danger)'}
              conteo={{ valor: k.cajaDisponible, formato: fDinero }} className="tg-entra" style={{ '--i': 3 }} />
            <KpiCard titulo="Proyección anual" Icono={TrendingUp} sub="ingreso − impuestos − costos (año completo)"
              color={k.utilidadNeta >= 0 ? undefined : 'var(--tg-danger)'}
              conteo={{ valor: k.utilidadNeta, formato: fDinero }} className="tg-entra" style={{ '--i': 4 }} />
            <KpiCard titulo="Clientes activos" Icono={Users}
              conteo={{ valor: k.clientesActivos, formato: fEntero }} className="tg-entra" style={{ '--i': 5 }} />
            <KpiCard titulo="Meses de colchón" Icono={Shield}
              sub={k.fijosMensuales ? `fijos ${dinero(k.fijosMensuales)}/mes` : 'sin costos fijos'}
              valor={k.mesesColchon ?? '—'}
              conteo={k.mesesColchon != null ? { valor: k.mesesColchon, formato: (v) => (Number.isInteger(k.mesesColchon) ? String(Math.round(v)) : v.toFixed(1)) } : undefined}
              className="tg-entra" style={{ '--i': 6 }} />
          </div>

          {/* Gráfica principal: trayectoria mensual */}
          <Panel
            titulo={`Trayectoria mensual ${anioGrafica}`}
            subtitulo="Recurrente = piso firme · Proyecto = temporal · la curva cae al terminar proyectos"
            accion={(
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-tg-muted" aria-hidden="true">
                {Object.entries(COLOR).map(([n, c]) => <span key={n} className="flex items-center gap-1.5"><Swatch color={c} />{n}</span>)}
              </div>
            )}
            className="lg:col-span-3 tg-entra"
            style={{ '--i': 7 }}
          >
            <div role="img" aria-label={`Trayectoria mensual de ingresos y utilidad, ${anioGrafica}`}>
              <ResponsiveContainer width="100%" height={320}>
                <ComposedChart
                  data={trayectoria.map((m) => ({
                    nombre: MESES[m.mes - 1],
                    Recurrente: m.ingresoRecurrente,
                    Proyecto: m.ingresoProyecto,
                    Utilidad: m.utilidad,
                  }))}
                  margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="gradRecurrente" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={COLOR.Recurrente} stopOpacity={0.42} />
                      <stop offset="100%" stopColor={COLOR.Recurrente} stopOpacity={0.03} />
                    </linearGradient>
                    <linearGradient id="gradProyecto" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={COLOR.Proyecto} stopOpacity={0.34} />
                      <stop offset="100%" stopColor={COLOR.Proyecto} stopOpacity={0.03} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid {...grid} vertical={false} />
                  <XAxis dataKey="nombre" {...eje} dy={4} />
                  <YAxis tickFormatter={(v) => dineroCorto(v)} {...eje} width={64} />
                  <Tooltip content={<TooltipTrayectoria />} cursor={cursor} />
                  <Area type="monotone" dataKey="Recurrente" stackId="ingreso" stroke={COLOR.Recurrente} strokeWidth={2.5} fill="url(#gradRecurrente)" activeDot={{ r: 4, fill: SUP, stroke: COLOR.Recurrente, strokeWidth: 2 }} {...anim} />
                  <Area type="monotone" dataKey="Proyecto" stackId="ingreso" stroke={COLOR.Proyecto} strokeWidth={2.5} fill="url(#gradProyecto)" activeDot={{ r: 4, fill: SUP, stroke: COLOR.Proyecto, strokeWidth: 2 }} {...anim} />
                  <Line type="monotone" dataKey="Utilidad" stroke={COLOR.Utilidad} strokeWidth={2.5} strokeDasharray="6 4" dot={{ r: 3, fill: SUP, stroke: COLOR.Utilidad, strokeWidth: 2 }} activeDot={{ r: 5, fill: SUP, stroke: COLOR.Utilidad, strokeWidth: 2.5 }} {...anim} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          {/* Composición del ingreso (dona) */}
          <Panel titulo="Composición del ingreso" subtitulo="qué tan “piso firme” es el período" className="tg-entra" style={{ '--i': 8 }}>
            {comp.total === 0 ? (
              <div className="h-[260px] flex items-center justify-center text-sm text-tg-muted">Sin ingresos en el período.</div>
            ) : (
              <>
                <div className="relative" role="img" aria-label={`Composición del ingreso: ${filasComp.map((f) => `${f.nombre} ${pct(f.valor)}%`).join(', ')}`}>
                  <ResponsiveContainer width="100%" height={240}>
                    <PieChart>
                      <Pie data={datosComp} dataKey="valor" nameKey="nombre" cx="50%" cy="50%" innerRadius={74} outerRadius={104} paddingAngle={2} cornerRadius={6} stroke="none" {...anim}>
                        {datosComp.map((d) => <Cell key={d.nombre} fill={d.color} />)}
                      </Pie>
                      <Tooltip content={<TooltipComposicion filas={datosComp} comp={comp} pct={pct} />} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-xs text-tg-muted">Total</span>
                    <span className="text-lg font-semibold tabular-nums">{dineroCorto(comp.total)}</span>
                  </div>
                </div>
                <div className="mt-2 grid gap-1">
                  {filasComp.map((f) => (
                    <div key={f.nombre} className="grid grid-cols-[88px_minmax(0,1fr)_40px] items-center gap-2 min-h-[28px] text-xs">
                      <span className="flex items-center gap-1.5 text-tg-muted"><Swatch color={f.color} />{f.nombre}</span>
                      <span className="tg-pista !h-1.5"><i className="tg-crece-x" style={{ width: `${pct(f.valor)}%`, background: f.color }} /></span>
                      <strong className="text-right font-semibold">{pct(f.valor)}%</strong>
                    </div>
                  ))}
                </div>
              </>
            )}
          </Panel>

          {/* Utilidad neta por proyecto (bloque de "actividad" de la referencia) */}
          <Panel
            titulo="Utilidad neta por proyecto"
            subtitulo="tras costos directos, IVA, ISR y overhead"
            accion={<Link to="/reportes" className="text-xs font-semibold text-tg-accent-text hover:underline inline-flex items-center gap-1 min-h-[32px]">Reportes detallados <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" /></Link>}
            className="lg:col-span-2 tg-entra"
            style={{ '--i': 9 }}
          >
            {datosUtil.length === 0 ? (
              <div className="h-[260px] flex items-center justify-center text-sm text-tg-muted">Sin proyectos con actividad en el período.</div>
            ) : (
              <div className="tg-tabla !p-0 max-h-[360px] overflow-y-auto">
                <table>
                  <thead>
                    <tr><th scope="col">Proyecto</th><th scope="col" className="hidden sm:table-cell">Cliente</th><th scope="col" className="w-[40%]">Utilidad</th><th scope="col" className="text-right">Monto</th></tr>
                  </thead>
                  <tbody>
                    {datosUtil.map((d, i) => {
                      const positivo = d.utilidad >= 0;
                      return (
                        <tr key={`${d.nombre}-${i}`}>
                          <td className="px-3.5 py-2.5 max-w-[220px] truncate">{d.nombre}</td>
                          <td className="px-3.5 py-2.5 text-tg-muted hidden sm:table-cell max-w-[180px] truncate">{d.cliente || '—'}</td>
                          <td className="px-3.5 py-2.5">
                            <span className="tg-pista !h-2" aria-hidden="true">
                              <i className="tg-crece-x" style={{ '--i': i, width: `${(Math.abs(d.utilidad) / maxUtil) * 100}%`, background: positivo ? COLOR.Recurrente : COLORES.peligro }} />
                            </span>
                          </td>
                          <td className={`px-3.5 py-2.5 text-right font-semibold whitespace-nowrap ${positivo ? '' : 'text-tg-danger'}`}>{dinero(d.utilidad)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <p className="lg:col-span-3 text-xs text-tg-muted px-1">
            Montos consolidados en GTQ (USD convertido al tipo de cambio configurado).
          </p>
        </div>
      )}
    </div>
  );
}
