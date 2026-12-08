import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';

// Indicador sutil en el header: pin naranja si la entidad tiene notas fijadas.
// El tooltip (title) muestra el contenido de las notas fijadas.
export default function NotaFijadaHeader({ entidadTipo, entidadId }) {
  const { data: notas = [] } = useQuery({
    queryKey: ['notas', entidadTipo, entidadId],
    queryFn: () => api.get('/notas', { params: { entidadTipo, entidadId } }).then((r) => r.data),
    enabled: !!entidadId,
  });
  const fijadas = notas.filter((n) => n.fijada);
  if (!fijadas.length) return null;
  const tooltip = fijadas.map((n) => `📌 ${n.contenido}`).join('\n\n');
  return (
    <span title={tooltip} className="inline-flex items-center text-toro-naranja-hondo dark:text-toro-naranja-claro cursor-help align-middle" aria-label="Notas fijadas">
      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M16 3l5 5-1.5 1.5-1-1-3.5 3.5.5 4.5L14 21l-4-4-5 5-1-1 5-5-4-4 4-1 4.5.5L17.5 8.5l-1-1L18 6z" />
      </svg>
    </span>
  );
}
