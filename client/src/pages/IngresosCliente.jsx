import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { dinero } from '../utils/formato';
import { Titulo, Badge, Cargando, Aviso, Tabla, Fila, Celda } from '../components/ui/Basicos';

// Ingresos por cliente (TORO Backoffice, Fase 5): ingreso mensual de cada
// cliente, lo que está por arrancar o pausado, el reembolso de pauta aparte,
// cuotas únicas y costos directos del año, peso en el ingreso y contenido.

const FACTURA = { SI: ['Con factura', 'success'], NO: ['Sin factura', undefined], POR_CONFIRMAR: ['Por confirmar', 'warning'] };
const monto = (v) => (v ? dinero(v) : '—');

export default function IngresosCliente() {
  const { data, isLoading, error } = useQuery({ queryKey: ['ingresos-cliente'], queryFn: () => api.get('/ingresos').then((r) => r.data) });

  if (isLoading) return <Cargando />;
  if (error) return <Aviso tono="danger">{mensajeError(error)}</Aviso>;

  const total = (k) => data.filas.reduce((t, f) => t + f[k], 0);

  return (
    <div>
      <Titulo descripcion={`Ingreso mensual de hoy: ${dinero(data.totalMensual)}. Los reembolsos de pauta no cuentan como ingreso; cuotas únicas y costos directos son de ${data.anio}.`}>
        Ingresos por cliente
      </Titulo>

      <Tabla
        columnas={['Cliente', 'Mensual hoy', 'Por arrancar', 'Cuotas únicas', 'Reembolso de pauta', 'Costos directos', 'Peso en el ingreso']}
        pie={(
          <tr className="font-semibold">
            <td className="px-4 py-3">Total</td>
            <td className="px-4 py-3 tabular-nums whitespace-nowrap">{dinero(data.totalMensual)}</td>
            <td className="px-4 py-3 tabular-nums whitespace-nowrap">{dinero(total('mensualPorArrancar'))}</td>
            <td className="px-4 py-3 tabular-nums whitespace-nowrap">{dinero(total('cuotasUnicas'))}</td>
            <td className="px-4 py-3 tabular-nums whitespace-nowrap">{dinero(total('reembolsoPauta'))}</td>
            <td className="px-4 py-3 tabular-nums whitespace-nowrap">{dinero(total('costosDirectos'))}</td>
            <td className="px-4 py-3" />
          </tr>
        )}
      >
        {data.filas.length === 0 && (
          <Fila><Celda className="text-tg-muted">Todavía no hay clientes con ingresos.</Celda></Fila>
        )}
        {data.filas.map((f) => {
          const [factura, tono] = FACTURA[f.cliente.preferenciaFactura] || FACTURA.POR_CONFIRMAR;
          return (
            <Fila key={f.cliente.id}>
              <Celda>
                <Link to={`/clientes/${f.cliente.id}`} className="font-semibold hover:underline">{f.cliente.nombre}</Link>
                <span className="mt-1 flex flex-wrap items-center gap-1.5">
                  <Badge tono={tono}>{factura}</Badge>
                  {!f.cliente.activo && <Badge>Inactivo</Badge>}
                </span>
                {f.contenido.length > 0 && (
                  <span className="block mt-1 text-xs text-tg-muted">{f.contenido.map((c) => `${c.cantidad} ${c.tipo}`).join(' · ')} al mes</span>
                )}
              </Celda>
              <Celda className="tabular-nums whitespace-nowrap font-semibold">{monto(f.mensualHoy)}</Celda>
              <Celda className="tabular-nums whitespace-nowrap">
                {f.mensualPorArrancar ? dinero(f.mensualPorArrancar)
                  : f.mensualPausado ? <>{dinero(f.mensualPausado)} <span className="text-xs text-tg-muted">pausado</span></> : '—'}
              </Celda>
              <Celda className="tabular-nums whitespace-nowrap">{monto(f.cuotasUnicas)}</Celda>
              <Celda className="tabular-nums whitespace-nowrap">{monto(f.reembolsoPauta)}</Celda>
              <Celda className="tabular-nums whitespace-nowrap">{monto(f.costosDirectos)}</Celda>
              <Celda className="min-w-[9rem]">
                {f.mensualHoy > 0 ? (
                  <span className="grid grid-cols-[minmax(0,1fr)_3rem] items-center gap-2">
                    <span className="h-2 rounded-full bg-tg-line overflow-hidden" aria-hidden="true">
                      <span className="block h-full rounded-full bg-tg-accent" style={{ width: `${f.peso}%` }} />
                    </span>
                    <span className="text-right tabular-nums text-sm">{Math.round(f.peso)} %</span>
                  </span>
                ) : <span className="text-tg-muted">—</span>}
              </Celda>
            </Fila>
          );
        })}
      </Tabla>
    </div>
  );
}
