import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import { useEmpresa } from '../context/EmpresaContext';
import { useTema } from '../context/TemaContext';
import { usePersistedState } from '../hooks/usePersistedState';
import { ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, CartesianGrid } from 'recharts';
import { dinero, dineroCorto, MESES } from '../utils/formato';
import { Cargando } from '../components/ui/Basicos';
import KpiCard from '../components/ui/KpiCard';

const ESTILO_TOOLTIP = { background: 'rgba(0,0,0,0.85)', border: '1px solid #7c3aed', borderRadius: 8, color: '#fff' };

const ROJO = '#ef4444', AMARILLO = '#eab308', VERDE = '#22c55e';
export const colorMargen = (m) => (m < 20 ? ROJO : m <= 40 ? AMARILLO : VERDE);

export default function FlujoCaja() {
  const { filtro, empresaActual } = useEmpresa();
  const { oscuro } = useTema();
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

  return (
    <div>
      {/* Filtros */}
      <div className="flex flex-wrap items-end gap-3 mb-5">
        <div>
          <label className="etiqueta">Año</label>
          <select className="campo !w-auto text-sm" value={anio} onChange={(e) => setAnio(e.target.value)}>
            {aniosOpc.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        <span className="text-sm text-neutral-500 pb-2.5">{empresaActual ? empresaActual.nombre : 'Todas las empresas'}</span>
        <button className="boton !py-1.5 text-sm ml-auto" onClick={descargarPDF} disabled={!meses}>Exportar PDF</button>
      </div>

      {isLoading || !meses ? <Cargando /> : (
        <>
          {/* FASE 4 — KPIs del año */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
            <KpiCard titulo="Total cobrado año" valor={dinero(resumen.cobrado)} sub="Ingresos reales" color={VERDE} />
            <KpiCard titulo="Total egresos año" valor={dinero(resumen.egresos)} sub="Costos + IVA + ISR" color={ROJO} />
            <KpiCard titulo="Ganancia neta año" valor={dinero(resumen.ganancia)} sub="Utilidad neta real" color={resumen.ganancia >= 0 ? VERDE : ROJO} />
            <KpiCard titulo="Margen promedio" valor={`${resumen.margenProm.toFixed(1)}%`} sub="Margen neto promedio" color={colorMargen(resumen.margenProm)} />
          </div>

          {/* FASE 2 — Tabla mensual */}
          <div className="tarjeta !p-0 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-white text-left" style={{ backgroundImage: 'linear-gradient(135deg, #7c3aed, #4c1d95)' }}>
                  {['Mes', 'Cobrado', 'Por cobrar', 'C. fijos', 'C. directos', 'IVA', 'ISR', 'Ganancia', 'Margen', 'Saldo acum.'].map((h, i) => (
                    <th key={h} className={`px-3 py-2.5 font-semibold whitespace-nowrap ${i === 0 ? '' : 'text-right'}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {meses.map((m) => (
                  <tr key={m.mes} className={`border-b border-neutral-100 dark:border-neutral-900 ${m.proyectado ? 'bg-[color:var(--accent-from)]/5' : ''}`}>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {MESES[m.mes - 1]}
                      {m.proyectado && <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded-full bg-[color:var(--accent-from)]/15 text-[color:var(--accent-from)]">proyectado</span>}
                    </td>
                    <td className="px-3 py-2 text-right text-green-600 dark:text-green-400">{dinero(m.cobrado)}</td>
                    <td className="px-3 py-2 text-right text-toro-naranja dark:text-toro-naranja-claro">{dinero(m.porCobrar)}</td>
                    <td className="px-3 py-2 text-right text-neutral-500">{dinero(m.costosFijos)}</td>
                    <td className="px-3 py-2 text-right text-neutral-500">{dinero(m.costosDirectos)}</td>
                    <td className="px-3 py-2 text-right text-red-500">{dinero(m.iva)}</td>
                    <td className="px-3 py-2 text-right text-red-500">{dinero(m.isr)}</td>
                    <td className={`px-3 py-2 text-right font-semibold ${m.ganancia >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-500'}`}>{dinero(m.ganancia)}</td>
                    <td className="px-3 py-2 text-right" style={{ color: m.cobrado > 0 ? colorMargen(m.margen) : undefined }}>{m.cobrado > 0 ? `${m.margen.toFixed(1)}%` : '—'}</td>
                    <td className={`px-3 py-2 text-right font-bold ${m.saldoAcumulado >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-500'}`}>{dinero(m.saldoAcumulado)}</td>
                  </tr>
                ))}
                {/* TOTAL */}
                <tr className="font-bold border-t-2 border-neutral-200 dark:border-neutral-800">
                  <td className="px-3 py-2.5">TOTAL</td>
                  <td className="px-3 py-2.5 text-right text-green-600 dark:text-green-400">{dinero(resumen.cobrado)}</td>
                  <td className="px-3 py-2.5 text-right text-toro-naranja dark:text-toro-naranja-claro">{dinero(resumen.porCobrar)}</td>
                  <td className="px-3 py-2.5 text-right text-neutral-500">{dinero(resumen.costosFijos)}</td>
                  <td className="px-3 py-2.5 text-right text-neutral-500">{dinero(resumen.costosDirectos)}</td>
                  <td className="px-3 py-2.5 text-right text-red-500">{dinero(resumen.iva)}</td>
                  <td className="px-3 py-2.5 text-right text-red-500">{dinero(resumen.isr)}</td>
                  <td className={`px-3 py-2.5 text-right ${resumen.ganancia >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-500'}`}>{dinero(resumen.ganancia)}</td>
                  <td className="px-3 py-2.5 text-right" style={{ color: resumen.cobrado > 0 ? colorMargen(resumen.ganancia / resumen.cobrado * 100) : undefined }}>{resumen.cobrado > 0 ? `${(resumen.ganancia / resumen.cobrado * 100).toFixed(1)}%` : '—'}</td>
                  <td className={`px-3 py-2.5 text-right ${resumen.saldoFinal >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-500'}`}>{dinero(resumen.saldoFinal)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* FASE 3 — Gráfica */}
          <div className="tarjeta mt-4">
            <h2 className="!text-lg mb-1">Cobrado vs egresos · saldo acumulado</h2>
            <p className="text-xs text-neutral-500 mb-3">En qué meses el negocio genera más y cómo evoluciona el saldo a lo largo del año.</p>
            <ResponsiveContainer width="100%" height={320}>
              <ComposedChart data={meses.map((m) => ({ nombre: MESES[m.mes - 1], Cobrado: m.cobrado, Egresos: m.totalEgresos, 'Saldo acumulado': m.saldoAcumulado }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="currentColor" opacity={0.1} />
                <XAxis dataKey="nombre" tick={{ fontSize: 12 }} stroke="currentColor" />
                <YAxis yAxisId="left" tickFormatter={(v) => dineroCorto(v)} tick={{ fontSize: 11 }} stroke="currentColor" width={64} />
                <YAxis yAxisId="right" orientation="right" tickFormatter={(v) => dineroCorto(v)} tick={{ fontSize: 11 }} stroke="currentColor" width={64} />
                <Tooltip formatter={(v, n) => [dinero(v), n]} contentStyle={ESTILO_TOOLTIP} />
                <Legend />
                <Bar yAxisId="left" dataKey="Cobrado" fill="#22c55e" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Bar yAxisId="left" dataKey="Egresos" fill="#ef4444" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Line yAxisId="right" type="monotone" dataKey="Saldo acumulado" stroke="#f97316" strokeWidth={2.5} dot={{ r: 3 }} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </div>
  );
}
