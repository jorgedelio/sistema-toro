import { useQuery } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { dinero, fechaDia } from '../utils/formato';
import { Titulo, Badge, Cargando, Aviso, Tabla, Fila, Celda } from '../components/ui/Basicos';

// Calendario fiscal (TORO Backoffice, Fase 5): IVA del mes estimado (débito −
// crédito), ISR trimestral y cierre contable. El ISR va sin monto hasta que se
// confirme el régimen con el contador (D4).

const plazo = (dias) => (dias === 0 ? 'hoy' : dias < 0 ? `venció hace ${-dias} d` : `en ${dias} d`);

export default function CalendarioFiscal() {
  const { data: c, isLoading, error } = useQuery({ queryKey: ['calendario-fiscal'], queryFn: () => api.get('/calendario-fiscal').then((r) => r.data) });

  if (isLoading) return <Cargando />;
  if (error) return <Aviso tono="danger">{mensajeError(error)}</Aviso>;

  return (
    <div>
      <Titulo descripcion="Montos estimados con lo registrado en el sistema. Las fechas son de referencia: confírmalas con tu contador.">
        Calendario fiscal
      </Titulo>

      <Tabla columnas={['Obligación', 'Fecha', 'Monto estimado', 'Detalle']}>
        {c.obligaciones.map((o) => (
          <Fila key={o.clave}>
            <Celda className="font-semibold">{o.titulo}</Celda>
            <Celda className="whitespace-nowrap">
              {fechaDia(o.fecha)}
              <span className="ml-2"><Badge tono={o.dias <= 14 ? 'warning' : 'info'}>{plazo(o.dias)}</Badge></span>
            </Celda>
            <Celda className="tabular-nums whitespace-nowrap font-semibold">
              {o.montoEstimado == null ? '—' : dinero(o.montoEstimado)}
              {o.montoEstimado != null && o.montoEstimado < 0 && <span className="block text-xs font-normal text-tg-muted">saldo a favor</span>}
            </Celda>
            <Celda className="text-sm text-tg-muted">
              {o.clave === 'iva' && <span className="block text-tg-ink">Débito {dinero(o.debito)} − crédito {dinero(o.credito)}</span>}
              {o.detalle}
            </Celda>
          </Fila>
        ))}
      </Tabla>
    </div>
  );
}
