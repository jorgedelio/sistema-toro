import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import { Landmark, TrendingUp, Wallet, Receipt, Scale, Percent } from 'lucide-react';
import { dinero } from '../utils/formato';
import { Titulo, Tabla, Fila, Celda, Badge, Cargando, Vacio, Segmentado } from '../components/ui/Basicos';
import KpiCard from '../components/ui/KpiCard';
import FlujoCaja from './FlujoCaja';

const inicioAnio = `${new Date().getFullYear()}-01-01`;
const hoy = new Date().toISOString().slice(0, 10);

export default function Reportes() {
  const [vista, setVista] = useState('utilidad');
  const [periodo, setPeriodo] = useState({ desde: inicioAnio, hasta: hoy });

  const { data: utilidades, isLoading: cargandoU } = useQuery({
    queryKey: ['utilidad-proyectos'],
    queryFn: () => api.get('/reportes/utilidad-proyectos').then((r) => r.data),
    enabled: vista === 'utilidad',
  });
  const { data: impuestos, isLoading: cargandoI } = useQuery({
    queryKey: ['impuestos', periodo],
    queryFn: () => api.get('/reportes/impuestos', { params: periodo }).then((r) => r.data),
    enabled: vista === 'impuestos',
  });

  return (
    <div>
      <Titulo descripcion="Rentabilidad por proyecto, impuestos del período y flujo de caja mensual. Montos en GTQ.">Reportes</Titulo>

      <div className="mb-4">
        <Segmentado
          etiqueta="Reporte"
          valor={vista}
          onCambiar={setVista}
          opciones={[
            { valor: 'utilidad', etiqueta: <><TrendingUp aria-hidden="true" /> Utilidad por proyecto</> },
            { valor: 'impuestos', etiqueta: <><Landmark aria-hidden="true" /> IVA e ISR</> },
            { valor: 'flujo', etiqueta: <><Wallet aria-hidden="true" /> Flujo de caja</> },
          ]}
        />
      </div>

      {vista === 'utilidad' && (
        cargandoU ? <Cargando /> : !utilidades?.length ? <Vacio>Sin proyectos para analizar.</Vacio> : (
          <>
            <p className="text-sm text-tg-muted mb-3 max-w-[80ch]">
              Utilidad neta = ingreso − IVA − ISR − costos directos − overhead (costos fijos prorrateados por el peso del ingreso).
            </p>
            <Tabla columnas={['Proyecto', 'Tipo', 'Ingreso', 'IVA', 'ISR', 'C. directos', 'Overhead', 'Utilidad neta', 'Margen']}>
              {utilidades.map((u) => (
                <Fila key={u.id}>
                  <Celda className="min-w-[200px]">
                    <Link className="tg-enlace font-semibold" to={`/proyectos/${u.id}`}>{u.nombre}</Link>
                    <div className="text-xs text-tg-muted mt-0.5">{u.cliente}</div>
                  </Celda>
                  <Celda><Badge tono={u.tipo === 'RECURRENTE' ? 'accent' : 'info'}>{u.tipo === 'RECURRENTE' ? 'Recurrente' : 'Proyecto'}</Badge></Celda>
                  <Celda className="whitespace-nowrap tabular-nums">{dinero(u.ingreso)}</Celda>
                  <Celda className="whitespace-nowrap tabular-nums text-tg-muted">−{dinero(u.iva)}</Celda>
                  <Celda className="whitespace-nowrap tabular-nums text-tg-muted">−{dinero(u.isr)}</Celda>
                  <Celda className="whitespace-nowrap tabular-nums text-tg-muted">−{dinero(u.costosDirectos)}</Celda>
                  <Celda className="whitespace-nowrap tabular-nums text-tg-muted">−{dinero(u.overhead)}</Celda>
                  <Celda className={`whitespace-nowrap tabular-nums font-bold ${u.utilidadNeta >= 0 ? 'text-tg-success' : 'text-tg-danger'}`}>{dinero(u.utilidadNeta)}</Celda>
                  <Celda className="whitespace-nowrap tabular-nums">
                    {u.margen}%
                    {u.margenObjetivo && (
                      <span className={`block text-xs ${u.margen >= u.margenObjetivo ? 'text-tg-success' : 'text-tg-danger'}`}>
                        {u.margen >= u.margenObjetivo ? 'Cumple' : 'Bajo'} obj. {u.margenObjetivo}%
                      </span>
                    )}
                  </Celda>
                </Fila>
              ))}
            </Tabla>
          </>
        )
      )}

      {vista === 'flujo' && <FlujoCaja />}

      {vista === 'impuestos' && (
        <>
          <div className="tg-filtros">
            <div>
              <label className="etiqueta" htmlFor="impuestos-desde">Desde</label>
              <input id="impuestos-desde" type="date" className="campo" value={periodo.desde} onChange={(e) => setPeriodo({ ...periodo, desde: e.target.value })} />
            </div>
            <div>
              <label className="etiqueta" htmlFor="impuestos-hasta">Hasta</label>
              <input id="impuestos-hasta" type="date" className="campo" value={periodo.hasta} onChange={(e) => setPeriodo({ ...periodo, hasta: e.target.value })} />
            </div>
            <p className="text-xs text-tg-muted self-end pb-3 max-w-[48ch]">Criterio de lo percibido: cuotas pagadas en el período (por fecha de pago).</p>
          </div>
          {/* Una sola empresa: el período se resume en cuatro cifras (sin tabla por empresa) */}
          {cargandoI ? <Cargando /> : !impuestos?.total.precio ? <Vacio>No hay pagos registrados en el período.</Vacio> : (
            <div className="grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-4 gap-3">
              <KpiCard titulo="Ingreso (con IVA)" Icono={Wallet} valor={dinero(impuestos.total.precio)} sub="cuotas pagadas" />
              <KpiCard titulo="Base imponible" Icono={Scale} valor={dinero(impuestos.total.base)} sub="ingreso ÷ 1.12" />
              <KpiCard titulo="IVA (12%)" Icono={Receipt} valor={dinero(impuestos.total.iva)} sub="débito fiscal" />
              <KpiCard titulo="ISR (5%)" Icono={Percent} valor={dinero(impuestos.total.isr)} sub="régimen opcional simplificado" />
            </div>
          )}
        </>
      )}
    </div>
  );
}
