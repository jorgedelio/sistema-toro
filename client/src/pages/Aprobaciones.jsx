// Aprobaciones (TORO Backoffice, Fase 3A): los gastos «Por aprobar», con
// aprobar / rechazar para quien tiene la capacidad `aprobar` (Gerencia), y la
// bitácora de lo que se hizo con los gastos.
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { dinero, fechaDia } from '../utils/formato';
import { Titulo, Tabla, Fila, Celda, Badge, Cargando, Vacio, Panel, Aviso } from '../components/ui/Basicos';
import { ModalFactura, useAccionesGasto } from '../components/egresos/Gastos';

const ACCIONES_LOG = {
  CREAR: 'Registró', EDITAR: 'Editó', ELIMINAR: 'Eliminó', APROBAR_GASTO: 'Aprobó',
  RECHAZAR_GASTO: 'Rechazó', PAGAR_GASTO: 'Pagó', EJECUTAR_AUTOMATIZACION: 'Automatización',
  AUTOMATIZACION: 'Automático:', MENSAJE_ENVIADO: 'Envió',
};

export default function Aprobaciones() {
  const { puede, esAdmin } = useAuth();
  const acciones = useAccionesGasto();
  const [facturando, setFacturando] = useState(null);
  const { data: gastos, isLoading } = useQuery({
    queryKey: ['aprobaciones'],
    queryFn: () => api.get('/costos', { params: { estadoPago: 'POR_APROBAR' } }).then((r) => r.data),
  });
  // Umbral de a6 (Configuración → Finanzas)
  const { data: finanzas } = useQuery({
    queryKey: ['config-finanzas'],
    queryFn: () => api.get('/config/finanzas').then((r) => r.data),
  });
  const { data: bitacora } = useQuery({
    queryKey: ['bitacora-gastos'],
    queryFn: () => api.get('/logs', { params: { entidadTipo: 'COSTO', limit: 25 } }).then((r) => r.data.logs),
  });
  if (isLoading) return <Cargando />;

  const umbral = Number(finanzas?.umbralAprobacion || 0);
  const ocupado = acciones.aprobar.isPending || acciones.rechazar.isPending;
  const total = (gastos || []).reduce((s, g) => s + (g.moneda === 'USD' ? 0 : Number(g.monto)), 0);

  return (
    <div>
      <Titulo descripcion={umbral > 0
        ? `Nada sale de la cuenta de Toro sin tu visto bueno, salvo gastos de hasta ${dinero(umbral, 'GTQ')} con factura, que se aprueban solos.`
        : 'Nada sale de la cuenta de Toro sin tu visto bueno.'}
      >
        Aprobaciones
      </Titulo>

      {!puede('aprobar') && <Aviso className="mb-4">Solo Gerencia aprueba o rechaza gastos. Aquí ves lo que está esperando su visto bueno.</Aviso>}

      {!gastos?.length ? <Vacio>No hay pagos pendientes de aprobación.</Vacio> : (
        <Tabla
          columnas={['Gasto', 'Proveedor', 'Concepto', 'Proyecto', 'Monto', 'Vence', '']}
          pie={gastos.length > 1 && (
            <tr>
              <td colSpan={4} className="px-4 py-2.5 text-right text-tg-muted whitespace-nowrap">{gastos.length} gastos por aprobar</td>
              <td className="px-4 py-2.5 font-semibold tabular-nums whitespace-nowrap">{total > 0 ? dinero(total, 'GTQ') : ''}</td>
              <td colSpan={2} />
            </tr>
          )}
        >
          {gastos.map((g) => (
            <Fila key={g.id}>
              <Celda className="whitespace-nowrap text-tg-muted tabular-nums">N.º {g.id}</Celda>
              <Celda className="font-semibold">{g.colaborador?.nombre || '—'}</Celda>
              <Celda className="min-w-[160px]">
                {g.descripcion}
                <span className="block mt-0.5">
                  {g.numeroFactura
                    ? <span className="text-xs text-tg-muted">Factura {g.numeroFactura}</span>
                    : <Badge tono="danger">{g.facturaPedida ? 'Factura solicitada' : 'Sin factura'}</Badge>}
                </span>
              </Celda>
              <Celda>{g.proyecto?.nombre || <span className="text-tg-muted">Gasto general</span>}</Celda>
              <Celda className="font-semibold whitespace-nowrap tabular-nums">{dinero(g.monto, g.moneda)}</Celda>
              <Celda className="whitespace-nowrap">
                {g.fechaVencimiento ? fechaDia(g.fechaVencimiento) : '—'}
                {g.vencido && <span className="block"><Badge tono="danger">Vencido</Badge></span>}
              </Celda>
              <Celda>
                <div className="flex gap-1.5 justify-end">
                  {!g.numeroFactura && puede('pagar') && (
                    <button type="button" className="boton-secundario !py-1 !px-2 text-xs whitespace-nowrap" aria-label={`Registrar factura: gasto N.º ${g.id}`} onClick={() => setFacturando(g)}>Registrar factura</button>
                  )}
                  {puede('aprobar') && (
                    <>
                      <button type="button" className="boton !py-1 !px-2 text-xs" disabled={ocupado} aria-label={`Aprobar: gasto N.º ${g.id}`} onClick={() => acciones.aprobar.mutate({ id: g.id })}>Aprobar</button>
                      <button type="button" className="boton-secundario !py-1 !px-2 text-xs" disabled={ocupado} aria-label={`Rechazar: gasto N.º ${g.id}`} onClick={() => acciones.rechazar.mutate({ id: g.id })}>Rechazar</button>
                    </>
                  )}
                </div>
              </Celda>
            </Fila>
          ))}
        </Tabla>
      )}

      <Panel titulo="Bitácora de gastos" subtitulo={esAdmin ? 'Lo que cada persona hizo con los gastos' : 'Lo que tú hiciste con los gastos'} className="mt-6">
        {!bitacora?.length ? <p className="text-sm text-tg-muted">Cada acción sobre un gasto queda registrada aquí.</p> : (
          <ul className="divide-y divide-tg-line">
            {bitacora.map((l) => (
              <li key={l.id} className="py-2 text-sm">
                <span className="font-medium">{ACCIONES_LOG[l.accion] || l.accion}</span> {l.entidadNombre || `gasto N.º ${l.entidadId}`}
                <span className="block text-xs text-tg-muted">{new Date(l.creadoEn).toLocaleString('es-GT', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Guatemala' })} · {l.usuario?.nombre || 'Sistema'}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {facturando && <ModalFactura gasto={facturando} onCerrar={() => setFacturando(null)} refrescar={acciones.refrescar} />}
    </div>
  );
}
