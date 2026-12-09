import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import { useEmpresa } from '../context/EmpresaContext';
import { usePersistedState } from '../hooks/usePersistedState';
import { ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, CartesianGrid } from 'recharts';
import { dinero, dineroCorto, MESES } from '../utils/formato';
import { FileDown } from 'lucide-react';
import { Cargando, Panel, Badge } from '../components/ui/Basicos';
import { useChartTheme, TooltipSeries } from '../components/charts';
import KpiCard from '../components/ui/KpiCard';

// Semáforo con tokens semánticos (pasan AA sobre el vidrio)
const ROJO = 'var(--tg-danger)', AMARILLO = 'var(--tg-warning)', VERDE = 'var(--tg-success)';
export const colorMargen = (m) => (m < 20 ? ROJO : m <= 40 ? AMARILLO : VERDE);
const signo = (v) => (v >= 0 ? 'text-tg-success' : 'text-tg-danger');
const COLUMNAS = ['Mes', 'Cobrado', 'Por cobrar', 'C. fijos', 'C. directos', 'IVA', 'ISR', 'Ganancia', 'Margen', 'Saldo acum.'];

export default function FlujoCaja() {
  const { filtro, empresaActual } = useEmpresa();
  const { oscuro, EJE, GRID, SUP, COLORES } = useChartTheme();
  const [anio, setAnio] = usePersistedState('reportes.flujoAnio', String(new Date().getFullYear()));

  const descargarPDF = async () => {
    const res = await api.get('/reportes/flujo-caja/pdf', { params: { ...filtro, anio, tema: oscuro ? 'oscuro' : 'claro' }, responseType: 'blob' });
    const slug = (empresaActual?.nombre || 'todas').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').toLowerCase();
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a'); a.href = url; a.download = `flujo-caja-${slug}-${anio}.pdf`;
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  };

  const { data: anios = [] } = useQuery({ queryKey: ['reportes-anios'], queryFn: () => api.get('/reportes/anios').then((r) => r.data) });
  const { data: meses, isLoading } = useQuery({
    queryKey: ['flujo-caja', filtro, anio],
    queryFn: () => api.get('/reportes/flujo-caja', { params: { ...filtro, anio } }).then((r) => r.data),
  });

  const aniosOpc = useMemo(() => [...new Set([...anios, new Date().getFullYear()])].sort((a, b) => b - a), [anios]);

  const resumen = useMemo(() => {
    if (!meses) return null;
    const sum = (k) => meses.reduce((s, m) => s + m[k], 0);
    const cobrado = sum('cobrado');
    const egresos = sum('totalEgresos');
    const conIngreso = meses.filter((m) => m.cobrado > 0);
    const margenProm = conIngreso.length ? conIngreso.reduce((s, m) => s + m.margen, 0) / conIngreso.length : 0;
    return {
      cobrado, egresos, ganancia: cobrado - egresos, margenProm,
      porCobrar: sum('porCobrar'), costosFijos: sum('costosFijos'), costosDirectos: sum('costosDirectos'),
      iva: sum('iva'), isr: sum('isr'), saldoFinal: meses[meses.length - 1]?.saldoAcumulado || 0,
    };
  }, [meses]);

  const ejeComun = { stroke: EJE, axisLine: false, tickLine: false, tick: { fontSize: 11, fill: EJE } };
  const colSerie = { Cobrado: COLORES.exito, Egresos: COLORES.peligro, 'Saldo acumulado': COLORES.naranja };
  const td = 'px-4 py-3 text-right tabular-nums whitespace-nowrap';

  return (
    <div>
      {/* Filtros */}
      <div className="tg-filtros !items-end">
        <div>
          <label className="etiqueta" htmlFor="flujo-anio">Año</label>
          <select id="flujo-anio" className="campo" value={anio} onChange={(e) => setAnio(e.target.value)}>
            {aniosOpc.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        <span className="text-sm text-tg-muted pb-3">{empresaActual ? empresaActual.nombre : 'Todas las empresas'}</span>
        <button className="boton-secundario sm:ml-auto" onClick={descargarPDF} disabled={!meses}><FileDown aria-hidden="true" /> Exportar PDF</button>
      </div>

      {isLoading || !meses ? <Cargando /> : (
        <>
          {/* KPIs del año */}
          <div className="grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
            <KpiCard titulo="Total cobrado año" valor={dinero(resumen.cobrado)} sub="Ingresos reales" color={VERDE} className="tg-entra" style={{ '--i': 0 }} />
            <KpiCard titulo="Total egresos año" valor={dinero(resumen.egresos)} sub="Costos + IVA + ISR" color={ROJO} className="tg-entra" style={{ '--i': 1 }} />
            <KpiCard titulo="Ganancia neta año" valor={dinero(resumen.ganancia)} sub="Utilidad neta real" color={resumen.ganancia >= 0 ? VERDE : ROJO} className="tg-entra" style={{ '--i': 2 }} />
            <KpiCard titulo="Margen promedio" valor={`${resumen.margenProm.toFixed(1)}%`} sub="Margen neto promedio" color={colorMargen(resumen.margenProm)} className="tg-entra" style={{ '--i': 3 }} />
          </div>

          {/* Tabla mensual */}
          <div className="tarjeta tg-tabla mb-3">
            <table>
              <thead>
                <tr>
                  {COLUMNAS.map((h, i) => <th key={h} scope="col" className={i === 0 ? '' : '!text-right'}>{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {meses.map((m) => (
                  <tr key={m.mes}>
                    <td className="px-4 py-3 whitespace-nowrap font-medium">
                      {MESES[m.mes - 1]}
                      {m.proyectado && <span className="ml-2"><Badge tono="accent">Proyectado</Badge></span>}
                    </td>
                    <td className={td}>{dinero(m.cobrado)}</td>
                    <td className={`${td} text-tg-accent-text`}>{dinero(m.porCobrar)}</td>
                    <td className={`${td} text-tg-muted`}>{dinero(m.costosFijos)}</td>
                    <td className={`${td} text-tg-muted`}>{dinero(m.costosDirectos)}</td>
                    <td className={`${td} text-tg-muted`}>{dinero(m.iva)}</td>
                    <td className={`${td} text-tg-muted`}>{dinero(m.isr)}</td>
                    <td className={`${td} font-semibold ${signo(m.ganancia)}`}>{dinero(m.ganancia)}</td>
                    <td className={td} style={{ color: m.cobrado > 0 ? colorMargen(m.margen) : undefined }}>{m.cobrado > 0 ? `${m.margen.toFixed(1)}%` : '—'}</td>
                    <td className={`${td} font-bold ${signo(m.saldoAcumulado)}`}>{dinero(m.saldoAcumulado)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-bold">
                  <td className="px-4 py-3">Total</td>
                  <td className={td}>{dinero(resumen.cobrado)}</td>
                  <td className={`${td} text-tg-accent-text`}>{dinero(resumen.porCobrar)}</td>
                  <td className={td}>{dinero(resumen.costosFijos)}</td>
                  <td className={td}>{dinero(resumen.costosDirectos)}</td>
                  <td className={td}>{dinero(resumen.iva)}</td>
                  <td className={td}>{dinero(resumen.isr)}</td>
                  <td className={`${td} ${signo(resumen.ganancia)}`}>{dinero(resumen.ganancia)}</td>
                  <td className={td} style={{ color: resumen.cobrado > 0 ? colorMargen(resumen.ganancia / resumen.cobrado * 100) : undefined }}>{resumen.cobrado > 0 ? `${(resumen.ganancia / resumen.cobrado * 100).toFixed(1)}%` : '—'}</td>
                  <td className={`${td} ${signo(resumen.saldoFinal)}`}>{dinero(resumen.saldoFinal)}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Gráfica */}
          <Panel titulo="Cobrado vs egresos · saldo acumulado" subtitulo="En qué meses el negocio genera más y cómo evoluciona el saldo a lo largo del año.">
            <ResponsiveContainer width="100%" height={320}>
              <ComposedChart data={meses.map((m) => ({ nombre: MESES[m.mes - 1], Cobrado: m.cobrado, Egresos: m.totalEgresos, 'Saldo acumulado': m.saldoAcumulado }))}>
                <CartesianGrid stroke={GRID} strokeDasharray="2 5" vertical={false} />
                <XAxis dataKey="nombre" {...ejeComun} dy={4} />
                <YAxis yAxisId="left" tickFormatter={(v) => dineroCorto(v)} {...ejeComun} width={64} />
                <YAxis yAxisId="right" orientation="right" tickFormatter={(v) => dineroCorto(v)} {...ejeComun} width={64} />
                <Tooltip content={<TooltipSeries formato={(v) => dinero(v)} colores={colSerie} />} cursor={{ fill: EJE, opacity: 0.08 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" iconSize={9} />
                <Bar yAxisId="left" dataKey="Cobrado" fill={colSerie.Cobrado} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Bar yAxisId="left" dataKey="Egresos" fill={colSerie.Egresos} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Line yAxisId="right" type="monotone" dataKey="Saldo acumulado" stroke={colSerie['Saldo acumulado']} strokeWidth={2.5} dot={{ r: 3, fill: SUP, stroke: colSerie['Saldo acumulado'], strokeWidth: 2 }} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </Panel>
        </>
      )}
    </div>
  );
}
