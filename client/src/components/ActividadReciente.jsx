import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import { api } from '../api/client';
import { Panel } from './ui/Basicos';

const NOUN = { PROYECTO: 'este proyecto', CLIENTE: 'este cliente', COTIZACION: 'esta cotización', PAUTA: 'esta pauta' };

// Frase compacta según la acción ("editó este proyecto", "marcó ... como pagada", …)
function frase(log, noun) {
  switch (log.accion) {
    case 'CREAR': return `creó ${noun}`;
    case 'EDITAR': return `editó ${noun}`;
    case 'ELIMINAR': return `eliminó ${noun}`;
    case 'RESTAURAR': return `restauró ${noun}`;
    case 'DUPLICAR': return `duplicó ${noun}`;
    case 'EXPORTAR_PDF': return `exportó el PDF de ${noun}`;
    case 'CAMBIAR_ETAPA': return `cambió la etapa${log.valorDespues?.etapa ? ` a ${log.valorDespues.etapa}` : ''}`;
    case 'CAMBIAR_ESTADO': return `cambió el estado${log.valorDespues?.estado ? ` a ${log.valorDespues.estado}` : ''}`;
    case 'ENVIAR_COTIZACION': return `marcó ${noun} como enviada`;
    case 'MARCAR_PAGADA': return `marcó ${log.entidadNombre || noun} como pagada`;
    case 'DESHACER_PAGO': return `revirtió el pago de ${log.entidadNombre || noun}`;
    case 'REGISTRAR_COBRO': return `registró un cobro de ${log.entidadNombre || noun}`;
    case 'ANULAR_COBRO': return `anuló un cobro de ${log.entidadNombre || noun}`;
    case 'RECORDAR': return `preparó un recordatorio de ${log.entidadNombre || noun}`;
    case 'PREPARAR_ESTADOS': return 'preparó los estados de cuenta';
    case 'MENSAJE_ENVIADO': return `marcó enviado el ${log.entidadNombre || 'mensaje'}`;
    case 'SUBIR_ARCHIVO': return `subió un archivo a ${noun}`;
    case 'ELIMINAR_ARCHIVO': return `quitó un archivo de ${noun}`;
    default: return `actualizó ${noun}`;
  }
}

const iniciales = (n) => (n || '?').split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();

function relativo(f) {
  const ms = Date.now() - new Date(f);
  const min = Math.floor(ms / 60000);
  if (min < 1) return 'hace un momento';
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} ${h === 1 ? 'hora' : 'horas'}`;
  const d = Math.floor(h / 24);
  if (d === 1) return 'ayer';
  if (d < 30) return `hace ${d} días`;
  return new Date(f).toLocaleDateString('es-GT', { day: 'numeric', month: 'short', year: 'numeric' });
}

// Muestra los últimos 5 logs del elemento (quién hizo qué y cuándo). Distinta de las notas.
export default function ActividadReciente({ entidadTipo, entidadId }) {
  const { data } = useQuery({
    queryKey: ['actividad-reciente', entidadTipo, entidadId],
    queryFn: () => api.get('/logs', { params: { entidadTipo, entidadId, limit: 5 } }).then((r) => r.data),
    enabled: !!entidadId,
  });
  const logs = data?.logs ?? [];
  const noun = NOUN[entidadTipo] || 'este elemento';

  return (
    <Panel
      titulo="Actividad reciente"
      className="mb-3"
      accion={(
        <Link to={`/configuracion?entidadTipo=${entidadTipo}&entidadId=${entidadId}`} className="tg-enlace text-sm inline-flex items-center gap-1 min-h-[32px]">
          Ver todo el historial <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>
      )}
    >
      {!logs.length ? (
        <p className="text-sm text-tg-muted">Aún no hay actividad registrada para {noun}.</p>
      ) : (
        <ul className="divide-y divide-tg-line">
          {logs.map((l) => (
            <li key={l.id} className="flex items-center gap-3 text-sm py-2.5 first:pt-0 last:pb-0">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold bg-tg-primary text-tg-primary-ink" aria-hidden="true">{iniciales(l.usuarioNombre)}</span>
              <span className="flex-1 min-w-0">
                <span className="font-semibold">{l.usuarioNombre}</span> {frase(l, noun)}
              </span>
              <span className="text-tg-muted text-xs whitespace-nowrap">{relativo(l.creadoEn)}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
