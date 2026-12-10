import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ComposedChart, Bar, Cell, ReferenceLine, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { Repeat, Landmark, Wallet, AlertTriangle, Receipt, HandCoins, Play } from 'lucide-react';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { dinero, dineroCorto } from '../utils/formato';
import { Titulo, Panel, Badge, Cargando, Aviso } from '../components/ui/Basicos';
import KpiCard from '../components/ui/KpiCard';
import { useChartTheme, TooltipCard, Swatch } from '../components/charts';
import { consultaPendientes, TONO_TIPO } from '../components/pendientes/Pendientes';
import Dashboard from './Dashboard';

// Tablero (TORO Backoffice, Fase 5; D12): los indicadores de hoy del
// Backoffice —ingreso mensual, bancos, por cobrar, vencido, por pagar, cobrado
// del mes—, el flujo de 8 semanas con su mínimo, la antigüedad de cartera, la
// bandeja y el piloto automático. Debajo sigue completo el Dashboard por período.

const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const diaCorto = (iso) => { const [, m, d] = iso.split('-').map(Number); return `${d} ${MESES_CORTOS[m - 1]}`; };
const recorte = (t, n = 140) => (t.length > n ? `${t.slice(0, n)}…` : t);

function TooltipFlujo({ active, payload, minimo }) {
  if (!active || !payload?.length) return null;
  const w = payload[0].payload;
  return (
    <TooltipCard>
      <div className="font-semibold mb-1.5">Semana del {diaCorto(w.desde)}</div>
      {[['Entradas', w.entradas], ['Salidas', w.salidas], ['Saldo proyectado', w.saldo]].map(([n, v]) => (
        <div key={n} className="flex items-center justify-between gap-5">
          <span className="text-tg-muted">{n}</span>
          <span className="font-semibold tabular-nums">{dinero(v)}</span>
        </div>
      ))}
      {w.saldo < minimo && <div className="mt-1.5"><Badge tono="danger">Bajo el mínimo</Badge></div>}
    </TooltipCard>
  );
}

function Flujo({ flujo }) {
  const { COLORES, EJE, grid, eje, anim } = useChartTheme();
  if (!flujo.conSaldoBancario) {
    return (
      <Panel titulo="Flujo de caja · 8 semanas" className="lg:col-span-2">
        <div>
          <Aviso tono="info">Captura el saldo de los bancos en <Link to="/bancos" className="tg-enlace">Bancos</Link> para proyectar el flujo.</Aviso>
        </div>
      </Panel>
    );
  }
  const datos = flujo.semanas.map((w) => ({ ...w, etiqueta: diaCorto(w.desde) }));
  const bajas = datos.filter((w) => w.saldo < flujo.minimoCaja).length;
  return (
    <Panel
      titulo="Flujo de caja · 8 semanas"
      subtitulo={`Saldo proyectado por semana. Mínimo de caja: ${dinero(flujo.minimoCaja)}`}
      accion={(
        <div className="flex items-center gap-3 text-xs text-tg-muted">
          <span className="flex items-center gap-1.5"><span className="inline-block w-2.5 h-2.5 rounded-full shrink-0" style={{ background: EJE, opacity: 0.5 }} />Saldo</span>
          <span className="flex items-center gap-1.5"><Swatch color={COLORES.naranja} />Bajo el mínimo</span>
        </div>
      )}
      className="lg:col-span-2"
    >
      <div role="img" aria-label={`Saldo proyectado de las próximas 8 semanas; ${bajas ? `${bajas} ${bajas === 1 ? 'semana baja' : 'semanas bajan'} del mínimo` : 'ninguna semana baja del mínimo'}`}>
        <ResponsiveContainer width="100%" height={240}>
          <ComposedChart data={datos} margin={{ top: 12, right: 58, left: 0, bottom: 0 }}>
            <CartesianGrid {...grid} vertical={false} />
            <XAxis dataKey="etiqueta" {...eje} dy={4} />
            <YAxis tickFormatter={(v) => dineroCorto(v)} {...eje} width={64} />
            <Tooltip content={<TooltipFlujo minimo={flujo.minimoCaja} />} cursor={{ fill: EJE, fillOpacity: 0.08 }} />
            <Bar dataKey="saldo" radius={[6, 6, 0, 0]} maxBarSize={44} {...anim}>
              {/* Neutro = sobre el mínimo; naranja (como «Vencido») = baja del mínimo:
                  rojo y naranja casi no se distinguen en el tema oscuro. */}
              {datos.map((w) => (w.saldo < flujo.minimoCaja
                ? <Cell key={w.desde} fill={COLORES.naranja} />
                : <Cell key={w.desde} fill={EJE} fillOpacity={0.5} />))}
            </Bar>
            <ReferenceLine y={flujo.minimoCaja} stroke={EJE} strokeDasharray="5 4"
              label={{ value: 'Mínimo', position: 'right', fill: EJE, fontSize: 11 }} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </Panel>
  );
}

function Antiguedad({ antiguedad, diasParaCobrar }) {
  const { COLORES, EJE } = useChartTheme();
  const max = Math.max(1, ...antiguedad.map((a) => a.monto));
  return (
    <Panel
      titulo="Antigüedad de cartera"
      subtitulo={diasParaCobrar == null ? 'Saldos por cobrar según su vencimiento' : `En promedio se cobra a los ${diasParaCobrar} días de emitir`}
    >
      <ul className="flex flex-col gap-3">
        {antiguedad.map((a, i) => (
          <li key={a.rango} className="grid grid-cols-[6.5rem_minmax(0,1fr)_auto] items-center gap-3 text-sm">
            <span className="text-tg-muted">{a.rango}</span>
            <span className="h-2.5 rounded-full bg-tg-line overflow-hidden" aria-hidden="true">
              <span className="block h-full rounded-full" style={{ width: `${(a.monto / max) * 100}%`, background: i ? COLORES.naranja : EJE, opacity: i ? 0.55 + i * 0.15 : 0.55 }} />
            </span>
            <span className="font-semibold tabular-nums text-right">{dinero(a.monto)}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function BandejaResumen() {
  const { data } = useQuery(consultaPendientes);
  const items = data?.items || [];
  return (
    <Panel titulo={`Bandeja · ${items.length} ${items.length === 1 ? 'pendiente' : 'pendientes'}`}>
      <ul className="flex flex-col gap-3">
        {items.length === 0 && <li className="text-sm text-tg-muted">Todo al día.</li>}
        {items.slice(0, 5).map((i) => (
          <li key={i.id} className="flex items-start gap-2.5 text-sm">
            <Badge tono={TONO_TIPO[i.tipo] || 'info'}>{i.tipo}</Badge>
            <span className="min-w-0">{recorte(i.titulo)}</span>
          </li>
        ))}
      </ul>
      {items.length > 0 && <p className="mt-4 text-sm"><Link to="/bandeja" className="tg-enlace">Ver la bandeja completa</Link></p>}
    </Panel>
  );
}

function Piloto({ automatico }) {
  const { data: registro = [], isLoading } = useQuery({
    queryKey: ['automatizaciones', 'registro', 6],
    queryFn: () => api.get('/automatizaciones/registro', { params: { limite: 6 } }).then((r) => r.data),
  });
  return (
    <Panel titulo="Piloto automático" subtitulo={automatico ? 'Corre solo cada día desde las 6:00' : 'El ciclo automático está apagado: ejecútalo a mano'}>
      <ul className="flex flex-col gap-3 text-sm">
        {!isLoading && registro.length === 0 && <li className="text-tg-muted">Aún no ha corrido ningún ciclo.</li>}
        {registro.map((l) => (
          <li key={l.id}>
            <span className="block">{l.texto}</span>
            <span className="block text-xs text-tg-muted">
              {new Date(l.fecha).toLocaleString('es-GT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · {l.regla}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm"><Link to="/automatizaciones" className="tg-enlace">Ver automatizaciones</Link></p>
    </Panel>
  );
}

export default function Tablero() {
  const { puede } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const { data: t, isLoading, error } = useQuery({ queryKey: ['tablero'], queryFn: () => api.get('/tablero').then((r) => r.data) });
  const ciclo = useMutation({
    mutationFn: () => api.post('/automatizaciones/ciclo').then((r) => r.data),
    onSuccess: (r) => {
      toast(r.mensaje);
      ['tablero', 'pendientes', 'automatizaciones', 'inicio'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
    },
    onError: (e) => toast(mensajeError(e), 'error'),
  });

  const accion = puede('ciclo') && (
    <button type="button" className="boton" onClick={() => ciclo.mutate()} disabled={ciclo.isPending}>
      <Play aria-hidden="true" /> {ciclo.isPending ? 'Ejecutando…' : 'Ejecutar ciclo automático'}
    </button>
  );

  return (
    <div>
      <Titulo descripcion="Cómo está Toro hoy y hacia dónde va la caja. Abajo, el detalle por período." accion={accion}>
        Tablero
      </Titulo>

      {isLoading ? <Cargando /> : error ? <Aviso tono="danger">{mensajeError(error)}</Aviso> : (
        <>
          <div className="grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-3 gap-3 mb-3">
            <KpiCard titulo="Ingreso mensual" Icono={Repeat} valor={dinero(t.ingresoMensual)} sub={`+${dinero(t.ingresoPorArrancar)} por arrancar`} className="tg-entra" style={{ '--i': 0 }} />
            <KpiCard titulo="En bancos" Icono={Landmark} valor={t.saldoBancos == null ? '—' : dinero(t.saldoBancos)}
              sub={t.saldoBancos == null ? 'Captura el saldo en Bancos' : 'saldo de las cuentas'} className="tg-entra" style={{ '--i': 1 }} />
            <KpiCard titulo="Por cobrar" Icono={Wallet} valor={dinero(t.porCobrar)}
              sub={`${t.cuentasAbiertas} ${t.cuentasAbiertas === 1 ? 'cuenta abierta' : 'cuentas abiertas'}`} className="tg-entra" style={{ '--i': 2 }} />
            <KpiCard titulo="Vencido" Icono={AlertTriangle} valor={dinero(t.vencido)} tono={t.vencido > 0 ? 'naranja' : undefined}
              sub={`${t.porCobrar ? Math.round((t.vencido / t.porCobrar) * 100) : 0} % de la cartera`} className="tg-entra" style={{ '--i': 3 }} />
            <KpiCard titulo="Por pagar" Icono={Receipt} valor={dinero(t.porPagar)}
              sub={`${t.gastosPorAprobar} ${t.gastosPorAprobar === 1 ? 'espera' : 'esperan'} aprobación`} className="tg-entra" style={{ '--i': 4 }} />
            <KpiCard titulo="Cobrado del mes" Icono={HandCoins} valor={dinero(t.cobradoMes)} tono="vino" sub="cobros registrados en el mes" className="tg-entra" style={{ '--i': 5 }} />
          </div>
          <div className="grid gap-3 lg:grid-cols-3 mb-3">
            <Flujo flujo={t.flujo} />
            <Antiguedad antiguedad={t.antiguedad} diasParaCobrar={t.diasParaCobrar} />
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            <BandejaResumen />
            <Piloto automatico={t.cicloAutomatico} />
          </div>
        </>
      )}

      <Dashboard embebido />
    </div>
  );
}
