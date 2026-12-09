import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import { useEmpresa } from '../context/EmpresaContext';
import { Landmark, TrendingUp, Wallet } from 'lucide-react';
import { dinero } from '../utils/formato';
import { Titulo, Tabla, Fila, Celda, Badge, Cargando, Vacio, Segmentado } from '../components/ui/Basicos';
import FlujoCaja from './FlujoCaja';

const inicioAnio = `${new Date().getFullYear()}-01-01`;
const hoy = new Date().toISOString().slice(0, 10);

export default function Reportes() {
  const { filtro } = useEmpresa();
  const [vista, setVista] = useState('utilidad');
  const [periodo, setPeriodo] = useState({ desde: inicioAnio, hasta: hoy });

  const { data: utilidades, isLoading: cargandoU } = useQuery({
    queryKey: ['utilidad-proyectos', filtro],
    queryFn: () => api.get('/reportes/utilidad-proyectos', { params: filtro }).then((r) => r.data),
    enabled: vista === 'utilidad',
  });
  const { data: impuestos, isLoading: cargandoI } = useQuery({
    queryKey: ['impuestos', filtro, periodo],
    queryFn: () => api.get('/reportes/impuestos', { params: { ...filtro, ...periodo } }).then((r) => r.data),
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
                    <div className="text-xs text-tg-muted mt-0.5">{u.cliente} · {u.empresa}</div>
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
          {cargandoI ? <Cargando /> : !impuestos?.filas.length ? <Vacio>No hay pagos registrados en el período.</Vacio> : (
            <Tabla
              columnas={['Empresa', 'Ingreso (con IVA)', 'Base imponible', 'IVA (12%)', 'ISR (5%)']}
              pie={(
                <tr>
                  <td className="px-4 py-3 font-bold">Total</td>
                  <td className="px-4 py-3 font-bold tabular-nums whitespace-nowrap">{dinero(impuestos.total.precio)}</td>
                  <td className="px-4 py-3 font-bold tabular-nums whitespace-nowrap">{dinero(impuestos.total.base)}</td>
                  <td className="px-4 py-3 font-bold tabular-nums whitespace-nowrap text-tg-accent-text">{dinero(impuestos.total.iva)}</td>
                  <td className="px-4 py-3 font-bold tabular-nums whitespace-nowrap text-tg-accent-text">{dinero(impuestos.total.isr)}</td>
                </tr>
              )}
            >
              {impuestos.filas.map((f) => (
                <Fila key={f.empresa}>
                  <Celda className="font-semibold">{f.empresa}</Celda>
                  <Celda className="tabular-nums whitespace-nowrap">{dinero(f.precio)}</Celda>
                  <Celda className="tabular-nums whitespace-nowrap">{dinero(f.base)}</Celda>
                  <Celda className="tabular-nums whitespace-nowrap">{dinero(f.iva)}</Celda>
                  <Celda className="tabular-nums whitespace-nowrap">{dinero(f.isr)}</Celda>
                </Fila>
              ))}
            </Tabla>
          )}
        </>
      )}
    </div>
  );
}
