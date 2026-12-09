import { useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ComposedChart, BarChart, LineChart, Area, Line, Bar, LabelList,
  XAxis, YAxis, Tooltip, Legend, ReferenceLine, ResponsiveContainer, CartesianGrid,
} from 'recharts';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { api } from '../api/client';
import { useEmpresa } from '../context/EmpresaContext';
import { useChartTheme, TooltipSeries } from '../components/charts';
import { useLogos } from '../hooks/useLogos';
import { usePersistedState } from '../hooks/usePersistedState';
import { dinero, dineroCorto, MESES } from '../utils/formato';
import { MESES_LARGOS } from './Pautas';
import { Titulo, Cargando } from '../components/ui/Basicos';

const cargarImagen = (src) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });

// Ícono de impresora (line-icon, mismo estilo que el resto del sistema)
function IconoImpresora() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 9V2h12v7" />
      <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
      <rect x="6" y="14" width="12" height="8" rx="1" />
    </svg>
  );
}

const NARANJA = '#f97316', AZUL = '#3b82f6', VERDE = '#22c55e', ROJO = '#ef4444', MORADO = '#8b5cf6', AMARILLO = '#eab308';

// Convierte un monto a GTQ según su moneda
const aGTQ = (m, moneda, tc) => (moneda === 'USD' ? Number(m || 0) * tc : Number(m || 0));

// Tarjeta de gráfica: título + descripción + contenido
function Grafica({ titulo, descripcion, extra, children }) {
  return (
    <div className="tarjeta">
      <div className="flex items-baseline justify-between gap-3 mb-1">
        <h2 className="!text-lg">{titulo}</h2>
        {extra}
      </div>
      <p className="text-xs text-neutral-500 mb-3">{descripcion}</p>
      {children}
    </div>
  );
}

export default function GraficasMarketing() {
  const { filtro } = useEmpresa();
  const { oscuro, SUP, EJE, GRID } = useChartTheme();
  const { logoOscuro, logoClaro } = useLogos();
  const [anio, setAnio] = usePersistedState('graficas.anio', String(new Date().getFullYear()));
  const [mesDesde, setMesDesde] = usePersistedState('graficas.mesDesde', '1');
  const [mesHasta, setMesHasta] = usePersistedState('graficas.mesHasta', '12');
  const [tabVentas, setTabVentas] = useState('CON_IVA'); // CON_IVA | SIN_IVA
  const [generandoPDF, setGenerandoPDF] = useState(false);
  const graficasRef = useRef(null);

  const { data: pautas = [], isLoading: cargandoP } = useQuery({
    queryKey: ['pautas', filtro],
    queryFn: () => api.get('/pautas', { params: filtro }).then((r) => r.data),
  });
  const { data: campanias = [], isLoading: cargandoC } = useQuery({
    queryKey: ['campanias', filtro],
    queryFn: () => api.get('/campanias', { params: filtro }).then((r) => r.data),
  });
  const { data: config } = useQuery({ queryKey: ['config'], queryFn: () => api.get('/config').then((r) => r.data) });
  const tc = Number(config?.tipoCambio) || 7.8;

  // Años disponibles (de las pautas) + año actual
  const anios = useMemo(
    () => [...new Set([...pautas.map((p) => p.anio), new Date().getFullYear()])].sort((a, b) => b - a),
    [pautas],
  );

  const desde = Math.min(Number(mesDesde), Number(mesHasta));
  const hasta = Math.max(Number(mesDesde), Number(mesHasta));
  const anioNum = Number(anio);

  // Serie mensual (gráficas 1–5): un punto por cada mes del rango, con 0 donde no hay datos
  const { serie, metaProm } = useMemo(() => {
    const pautasPeriodo = pautas.filter((p) => p.anio === anioNum && p.mes >= desde && p.mes <= hasta);
    const meses = [];
    for (let mes = desde; mes <= hasta; mes++) {
      const delMes = pautas.filter((p) => p.anio === anioNum && p.mes === mes);
      const ventas = delMes.reduce((s, p) => s + aGTQ(p.ventas, p.moneda, tc), 0);
      const leads = delMes.reduce((s, p) => s + Number(p.leads || 0), 0);
      const pedidos = delMes.reduce((s, p) => s + Number(p.pedidos || 0), 0);
      const comision = delMes.reduce((s, p) => s + aGTQ(p.comision, p.moneda, tc), 0);
      // Gasto de pauta del mes: campañas cuya fechaInicio cae en ese mes/año
      const gasto = campanias.reduce((s, c) => {
        const f = new Date(c.fechaInicio);
        return f.getFullYear() === anioNum && f.getMonth() + 1 === mes ? s + aGTQ(c.presupuesto, c.moneda, tc) : s;
      }, 0);
      meses.push({
        nombre: MESES[mes - 1],
        ventas,
        ventasSinIva: ventas / 1.12,
        leads,
        pedidos,
        comision,
        gasto,
        conversion: leads > 0 ? (pedidos / leads) * 100 : 0,
        ticket: pedidos > 0 ? ventas / pedidos : null, // sin pedidos → se omite del trazo
      });
    }
    const metas = pautasPeriodo.map((p) => aGTQ(p.meta, p.moneda, tc)).filter((m) => m > 0);
    const metaProm = metas.length ? metas.reduce((s, m) => s + m, 0) / metas.length : 0;
    return { serie: meses, metaProm };
  }, [pautas, campanias, anioNum, desde, hasta, tc]);

  // ROAS por pauta (gráfica 6): histórico completo, ignora los filtros de fecha
  const roasData = useMemo(() => {
    const gastoPorPauta = {};
    for (const c of campanias) {
      gastoPorPauta[c.pautaId] = (gastoPorPauta[c.pautaId] || 0) + aGTQ(c.presupuesto, c.moneda, tc);
    }
    return pautas
      .map((p) => {
        const gasto = gastoPorPauta[p.id] || 0;
        if (gasto <= 0) return null;
        return { nombre: p.nombre, roas: aGTQ(p.ventas, p.moneda, tc) / gasto };
      })
      .filter(Boolean)
      .sort((a, b) => b.roas - a.roas);
  }, [pautas, campanias, tc]);

  const periodo = `${MESES_LARGOS[desde - 1]}${desde !== hasta ? ` – ${MESES_LARGOS[hasta - 1]}` : ''} ${anioNum}`;

  // PDF de 1 página (landscape): captura las 6 gráficas con html2canvas y arma el documento con jsPDF
  const descargarPDF = async () => {
    if (!graficasRef.current || generandoPDF) return;
    setGenerandoPDF(true);
    try {
      // Modo exportación (Toro Glass): html2canvas no dibuja backdrop-filter ni entiende
      // color-mix(); durante la captura las tarjetas pasan a la superficie sólida
      // (--tg-surface) y el lienzo usa ese mismo color de fondo.
      const fondo = oscuro ? '#2A0A10' : '#FBF3E4'; // = --tg-surface
      const nodo = graficasRef.current;
      nodo.classList.add('tg-exportando');
      let canvas;
      try {
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        canvas = await html2canvas(nodo, { scale: 2, useCORS: true, backgroundColor: fondo });
      } finally {
        nodo.classList.remove('tg-exportando');
      }
      const img = canvas.toDataURL('image/png');
      const doc = new jsPDF('portrait', 'mm', 'a4');
      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();

      // Fondo de página = superficie sólida del tema (la misma del lienzo capturado)
      if (oscuro) doc.setFillColor(42, 10, 16); else doc.setFillColor(251, 243, 228);
      doc.rect(0, 0, pageW, pageH, 'F');

      // Header con gradiente de marca Toro: vino → naranja hondo (#500711 → #A63F14)
      const headerH = 26;
      const c1 = [80, 7, 17], c2 = [166, 63, 20], N = 80, sw = pageW / N;
      for (let i = 0; i < N; i++) {
        const t = i / (N - 1);
        doc.setFillColor(Math.round(c1[0] + (c2[0] - c1[0]) * t), Math.round(c1[1] + (c2[1] - c1[1]) * t), Math.round(c1[2] + (c2[2] - c1[2]) * t));
        doc.rect(i * sw, 0, sw + 0.5, headerH, 'F');
      }

      // Logo de marca (si es data URL) o texto "Toro"
      let x0 = 12;
      const logoSrc = logoOscuro || logoClaro;
      if (logoSrc && logoSrc.startsWith('data:')) {
        const im = await cargarImagen(logoSrc);
        if (im) {
          const h = 11, w = Math.min(50, h * (im.width / im.height));
          try { doc.addImage(logoSrc, 'PNG', 12, (headerH - h) / 2, w, h); x0 = 12 + w + 8; } catch { /* sigue con texto */ }
        }
      }
      if (x0 === 12) {
        doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(18);
        doc.text('Toro', 12, 16); x0 = 12 + doc.getTextWidth('Toro') + 8;
      }
      doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(15);
      doc.text('Gráficas de Marketing', x0, 12);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
      doc.text(periodo, x0, 19.5);

      // Cuerpo: imagen de las gráficas ajustada a la página (preservando proporción)
      const margin = 10, bodyTop = headerH + 5;
      const availW = pageW - margin * 2, availH = pageH - bodyTop - 12;
      const ratio = canvas.width / canvas.height;
      let w = availW, h = w / ratio;
      if (h > availH) { h = availH; w = h * ratio; }
      doc.addImage(img, 'PNG', (pageW - w) / 2, bodyTop, w, h);

      // Footer: solo la fecha de generación (sin hora), alineada a la derecha
      doc.setTextColor(150, 150, 150); doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
      const fecha = new Date().toLocaleDateString('es-GT', { day: 'numeric', month: 'long', year: 'numeric' });
      doc.text(`Generado el ${fecha}`, pageW - margin, pageH - 6, { align: 'right' });

      doc.save(`graficas-marketing-${anioNum}.pdf`);
    } finally {
      setGenerandoPDF(false);
    }
  };

  if (cargandoP || cargandoC) return <Cargando />;

  const selectMes = (val, set) => (
    <select className="campo !w-auto text-sm" value={val} onChange={(e) => set(e.target.value)}>
      {MESES.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
    </select>
  );

  // Lenguaje visual compartido (ejes/grilla sutiles, dots con relieve, cursores).
  // Animación apagada en todas: el export a PDF usa html2canvas y captura un frame estático.
  const ejeComun = { stroke: EJE, axisLine: false, tickLine: false, tick: { fontSize: 11, fill: EJE } };
  const gridH = { stroke: GRID, strokeDasharray: '2 5', vertical: false };   // líneas horizontales (barras/líneas verticales)
  const gridV = { stroke: GRID, strokeDasharray: '2 5', horizontal: false }; // líneas verticales (barras horizontales G6)
  const cursorBarra = { fill: EJE, opacity: 0.08 };
  const cursorLinea = { stroke: EJE, strokeWidth: 1, strokeDasharray: '3 3' };
  const dotRelieve = (c) => ({ r: 3, fill: SUP, stroke: c, strokeWidth: 2 });
  const dotActivo = (c) => ({ r: 5, fill: SUP, stroke: c, strokeWidth: 2.5 });

  return (
    <div>
      <Titulo>Gráficas</Titulo>

      {/* Filtros */}
      <div className="flex flex-wrap items-end gap-3 mb-5">
        <div>
          <label className="etiqueta">Año</label>
          <select className="campo !w-auto text-sm" value={anio} onChange={(e) => setAnio(e.target.value)}>
            {anios.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        <div><label className="etiqueta">Mes desde</label>{selectMes(mesDesde, setMesDesde)}</div>
        <div><label className="etiqueta">Mes hasta</label>{selectMes(mesHasta, setMesHasta)}</div>
        <button
          type="button"
          title="Descargar gráficas en PDF"
          aria-label="Descargar gráficas en PDF"
          disabled={generandoPDF}
          onClick={descargarPDF}
          className="ml-auto px-2 py-1 rounded-lg text-neutral-400 hover:text-[color:var(--accent-from)] hover:bg-neutral-100 dark:hover:bg-neutral-900 transition disabled:opacity-50"
        >
          <IconoImpresora />
        </button>
      </div>

      <div ref={graficasRef} className="grid lg:grid-cols-2 gap-4">
        {/* G1 — Evolución de Ventas Mensuales */}
        <Grafica
          titulo="Evolución de Ventas Mensuales"
          descripcion="Ventas reales por mes comparadas contra la meta para detectar crecimiento, caídas y oportunidades."
          extra={(
            <div className="flex gap-1">
              {[['CON_IVA', 'Ventas con IVA'], ['SIN_IVA', 'Ventas sin IVA']].map(([v, t]) => (
                <button key={v} onClick={() => setTabVentas(v)}
                  style={tabVentas === v ? { backgroundImage: 'var(--accent-grad)' } : undefined}
                  className={`px-2.5 py-1 rounded-lg text-xs border transition ${tabVentas === v ? 'text-white border-transparent' : 'border-neutral-200 dark:border-neutral-700 hover:border-[color:var(--accent-from)]'}`}>
                  {t}
                </button>
              ))}
            </div>
          )}
        >
          <ResponsiveContainer width="100%" height={280}>
            <ComposedChart data={serie}>
              <defs>
                <linearGradient id="gradVentas" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#fb923c" />
                  <stop offset="100%" stopColor={NARANJA} />
                </linearGradient>
              </defs>
              <CartesianGrid {...gridH} />
              <XAxis dataKey="nombre" {...ejeComun} dy={4} />
              <YAxis tickFormatter={(v) => dineroCorto(v)} {...ejeComun} width={64} />
              <Tooltip content={<TooltipSeries formato={(v) => dinero(v)} colores={{ Ventas: NARANJA }} />} cursor={cursorBarra} />
              <Bar dataKey={tabVentas === 'CON_IVA' ? 'ventas' : 'ventasSinIva'} name="Ventas" fill="url(#gradVentas)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              <ReferenceLine y={metaProm} stroke={VERDE} strokeDasharray="6 4" strokeWidth={2}
                label={{ value: `Meta prom. ${dineroCorto(metaProm)}`, position: 'insideTopRight', fill: VERDE, fontSize: 10 }} />
            </ComposedChart>
          </ResponsiveContainer>
        </Grafica>

        {/* G2 — Leads vs Pedidos por Mes */}
        <Grafica
          titulo="Leads vs Pedidos por Mes"
          descripcion="Volumen de leads generados versus pedidos cerrados por mes. Detecta si el cuello de botella es volumen o conversión."
        >
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={serie}>
              <defs>
                <linearGradient id="gradLeads" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#fb923c" /><stop offset="100%" stopColor={NARANJA} />
                </linearGradient>
                <linearGradient id="gradPedidos" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#60a5fa" /><stop offset="100%" stopColor={AZUL} />
                </linearGradient>
              </defs>
              <CartesianGrid {...gridH} />
              <XAxis dataKey="nombre" {...ejeComun} dy={4} />
              <YAxis {...ejeComun} width={44} />
              <Tooltip content={<TooltipSeries formato={(v) => Number(v).toLocaleString('es-GT')} colores={{ Leads: NARANJA, Pedidos: AZUL }} />} cursor={cursorBarra} />
              <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" iconSize={9} />
              <Bar dataKey="leads" name="Leads" fill="url(#gradLeads)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              <Bar dataKey="pedidos" name="Pedidos" fill="url(#gradPedidos)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </Grafica>

        {/* G3 — Comisión vs Gasto de Pauta */}
        <Grafica
          titulo="Comisión vs Gasto de Pauta"
          descripcion="Comisión generada versus inversión en pauta por mes. Cuando la comisión supera la línea de gasto, el negocio es rentable."
        >
          <ResponsiveContainer width="100%" height={280}>
            <ComposedChart data={serie}>
              <defs>
                <linearGradient id="gradComision" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={NARANJA} stopOpacity={0.3} />
                  <stop offset="100%" stopColor={NARANJA} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid {...gridH} />
              <XAxis dataKey="nombre" {...ejeComun} dy={4} />
              <YAxis tickFormatter={(v) => dineroCorto(v)} {...ejeComun} width={64} />
              <Tooltip content={<TooltipSeries formato={(v) => dinero(v)} colores={{ 'Comisión': NARANJA, 'Gasto pauta': ROJO }} />} cursor={cursorLinea} />
              <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" iconSize={9} />
              <Area type="monotone" dataKey="comision" name="Comisión" stroke={NARANJA} strokeWidth={2} fill="url(#gradComision)" activeDot={dotActivo(NARANJA)} isAnimationActive={false} />
              <Line type="monotone" dataKey="gasto" name="Gasto pauta" stroke={ROJO} strokeWidth={2.5} dot={dotRelieve(ROJO)} activeDot={dotActivo(ROJO)} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </Grafica>

        {/* G4 — Tasa de Conversión Mensual */}
        <Grafica
          titulo="Tasa de Conversión Mensual"
          descripcion="Porcentaje de leads que se convierten en pedidos. Indica si el problema es volumen de leads o calidad del cierre."
        >
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={serie} margin={{ top: 18, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid {...gridH} />
              <XAxis dataKey="nombre" {...ejeComun} dy={4} />
              <YAxis tickFormatter={(v) => `${v}%`} {...ejeComun} width={44} />
              <Tooltip content={<TooltipSeries formato={(v) => `${Number(v).toFixed(1)}%`} colores={{ 'Conversión': VERDE }} />} cursor={cursorLinea} />
              <Line type="monotone" dataKey="conversion" name="Conversión" stroke={VERDE} strokeWidth={2.5} dot={dotRelieve(VERDE)} activeDot={dotActivo(VERDE)} isAnimationActive={false}>
                <LabelList dataKey="conversion" position="top" formatter={(v) => `${Number(v).toFixed(1)}%`} style={{ fontSize: 10, fill: 'currentColor' }} />
              </Line>
            </LineChart>
          </ResponsiveContainer>
        </Grafica>

        {/* G5 — Ticket Promedio por Mes */}
        <Grafica
          titulo="Ticket Promedio por Mes"
          descripcion="Valor promedio por pedido cerrado. Si sube con más pedidos, se está vendiendo mejor. Si baja, se está vendiendo más barato."
        >
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={serie} margin={{ top: 18, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid {...gridH} />
              <XAxis dataKey="nombre" {...ejeComun} dy={4} />
              <YAxis tickFormatter={(v) => dineroCorto(v)} {...ejeComun} width={64} />
              <Tooltip content={<TooltipSeries formato={(v) => dinero(v)} colores={{ 'Ticket promedio': MORADO }} />} cursor={cursorLinea} />
              <Line type="monotone" dataKey="ticket" name="Ticket promedio" stroke={MORADO} strokeWidth={2.5} dot={dotRelieve(MORADO)} activeDot={dotActivo(MORADO)} connectNulls={false} isAnimationActive={false}>
                <LabelList dataKey="ticket" position="top" formatter={(v) => (v == null ? '' : dineroCorto(v))} style={{ fontSize: 10, fill: 'currentColor' }} />
              </Line>
            </LineChart>
          </ResponsiveContainer>
        </Grafica>

        {/* G6 — ROAS por Pauta (histórico completo, ignora filtros) */}
        <Grafica
          titulo="ROAS por Pauta"
          descripcion="Retorno sobre inversión publicitaria por pauta. Cuántos quetzales se generaron por cada quetzal invertido en pauta."
        >
          {roasData.length === 0 ? (
            <div className="h-[280px] flex items-center justify-center text-sm text-neutral-500">Sin pautas con campañas asociadas.</div>
          ) : (
            <ResponsiveContainer width="100%" height={Math.max(280, roasData.length * 38 + 20)}>
              <BarChart data={roasData} layout="vertical" margin={{ left: 8, right: 44, top: 4, bottom: 4 }}>
                <defs>
                  <linearGradient id="gradRoas" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor={NARANJA} />
                    <stop offset="100%" stopColor={AMARILLO} />
                  </linearGradient>
                </defs>
                <CartesianGrid {...gridV} />
                <XAxis type="number" tickFormatter={(v) => `${v.toFixed(1)}x`} {...ejeComun} />
                <YAxis type="category" dataKey="nombre" width={120} {...ejeComun} tick={{ fontSize: 12, fill: EJE }} />
                <Tooltip content={<TooltipSeries formato={(v) => `${Number(v).toFixed(2)}x`} colores={{ ROAS: NARANJA }} />} cursor={cursorBarra} />
                <Bar dataKey="roas" name="ROAS" fill="url(#gradRoas)" radius={[0, 4, 4, 0]} isAnimationActive={false}>
                  <LabelList dataKey="roas" position="right" formatter={(v) => `${Number(v).toFixed(2)}x`} style={{ fontSize: 11, fill: 'currentColor' }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </Grafica>
      </div>
    </div>
  );
}
