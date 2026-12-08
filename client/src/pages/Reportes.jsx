import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import { useEmpresa } from '../context/EmpresaContext';
import { dinero, fechaCorta } from '../utils/formato';
import { Titulo, Tabla, Fila, Celda, Badge, Cargando, Vacio } from '../components/ui/Basicos';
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
      <Titulo>Reportes</Titulo>

      <div className="flex gap-2 mb-4">
        {[['utilidad', 'Utilidad por proyecto'], ['impuestos', 'IVA e ISR por período'], ['flujo', 'Flujo de caja']].map(([v, nombre]) => (
          <button key={v} onClick={() => setVista(v)}
            className={`px-3 py-1.5 rounded-lg text-sm border transition ${vista === v ? 'bg-[image:var(--accent-grad)] text-white border-transparent shadow-suave' : 'border-neutral-300 dark:border-neutral-700 hover:border-[color:var(--accent-from)]'}`}>
            {nombre}
          </button>
        ))}
      </div>

      {vista === 'utilidad' && (
        cargandoU ? <Cargando /> : !utilidades?.length ? <Vacio>Sin proyectos para analizar.</Vacio> : (
          <>
            <p className="text-sm text-neutral-500 mb-3">
              Todos los montos en GTQ. Utilidad neta = ingreso − IVA − ISR − costos directos − overhead (costos fijos prorrateados por peso del ingreso).
            </p>
            <Tabla columnas={['Proyecto', 'Cliente', 'Tipo', 'Ingreso', 'IVA', 'ISR', 'C. directos', 'Overhead', 'Utilidad neta', 'Margen']}>
              {utilidades.map((u) => (
                <Fila key={u.id}>
                  <Celda><Link className="text-[color:var(--accent-from)] hover:underline font-semibold" to={`/proyectos/${u.id}`}>{u.nombre}</Link>
                    <div className="text-xs text-neutral-500">{u.empresa}</div></Celda>
                  <Celda>{u.cliente}</Celda>
                  <Celda>
                    <Badge clase={u.tipo === 'RECURRENTE' ? 'bg-toro-naranja/15 text-toro-naranja-hondo dark:text-toro-naranja-claro' : 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'}>
                      {u.tipo === 'RECURRENTE' ? 'Recurrente' : 'Proyecto'}
                    </Badge>
                  </Celda>
                  <Celda>{dinero(u.ingreso)}</Celda>
                  <Celda className="text-neutral-500">−{dinero(u.iva)}</Celda>
                  <Celda className="text-neutral-500">−{dinero(u.isr)}</Celda>
                  <Celda className="text-neutral-500">−{dinero(u.costosDirectos)}</Celda>
                  <Celda className="text-neutral-500">−{dinero(u.overhead)}</Celda>
                  <Celda className={`font-bold ${u.utilidadNeta >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-500'}`}>{dinero(u.utilidadNeta)}</Celda>
                  <Celda>
                    {u.margen}%
                    {u.margenObjetivo && (
                      <span className={`block text-xs ${u.margen >= u.margenObjetivo ? 'text-green-600' : 'text-red-500'}`}>obj. {u.margenObjetivo}%</span>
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
          <div className="flex flex-wrap items-end gap-3 mb-4">
            <div>
              <label className="etiqueta">Desde</label>
              <input type="date" className="campo !w-auto" value={periodo.desde} onChange={(e) => setPeriodo({ ...periodo, desde: e.target.value })} />
            </div>
            <div>
              <label className="etiqueta">Hasta</label>
              <input type="date" className="campo !w-auto" value={periodo.hasta} onChange={(e) => setPeriodo({ ...periodo, hasta: e.target.value })} />
            </div>
            <span className="text-xs text-neutral-500 pb-2.5">Criterio de lo percibido: cuotas pagadas en el período (fecha de pago).</span>
          </div>
          {cargandoI ? <Cargando /> : !impuestos?.filas.length ? <Vacio>No hay pagos registrados en el período.</Vacio> : (
            <Tabla columnas={['Empresa', 'Ingreso (con IVA)', 'Base imponible', 'IVA (12%)', 'ISR (5%)']}>
              {impuestos.filas.map((f) => (
                <Fila key={f.empresa}>
                  <Celda className="font-semibold">{f.empresa}</Celda>
                  <Celda>{dinero(f.precio)}</Celda>
                  <Celda>{dinero(f.base)}</Celda>
                  <Celda>{dinero(f.iva)}</Celda>
                  <Celda>{dinero(f.isr)}</Celda>
                </Fila>
              ))}
              <Fila>
                <Celda className="font-bold">TOTAL</Celda>
                <Celda className="font-bold">{dinero(impuestos.total.precio)}</Celda>
                <Celda className="font-bold">{dinero(impuestos.total.base)}</Celda>
                <Celda className="font-bold text-[color:var(--accent-from)]">{dinero(impuestos.total.iva)}</Celda>
                <Celda className="font-bold text-[color:var(--accent-from)]">{dinero(impuestos.total.isr)}</Celda>
              </Fila>
            </Tabla>
          )}
        </>
      )}
    </div>
  );
}
