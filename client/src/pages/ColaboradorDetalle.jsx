import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import { dinero, fechaCorta } from '../utils/formato';
import { Titulo, Tabla, Fila, Celda, Badge, Cargando, Vacio } from '../components/ui/Basicos';

const TIPO_PERSONA = { COLABORADOR: 'Colaborador', PROVEEDOR: 'Proveedor' };

export default function ColaboradorDetalle() {
  const { id } = useParams();

  const { data: persona, isLoading } = useQuery({
    queryKey: ['colaborador', id],
    queryFn: () => api.get(`/colaboradores/${id}`).then((r) => r.data),
  });

  if (isLoading || !persona) return <Cargando />;

  const directos = (persona.costos || []).filter((c) => c.tipo === 'DIRECTO');

  return (
    <div>
      <Link to="/colaboradores" className="text-sm text-[color:var(--accent-from)] hover:underline">← Equipo</Link>
      <Titulo>{persona.nombre}</Titulo>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="tarjeta">
          <div className="text-xs text-neutral-500 mb-1">Tipo</div>
          <Badge clase="bg-pink-100 text-pink-700 dark:bg-pink-900/40 dark:text-pink-300">{TIPO_PERSONA[persona.tipo] || 'Colaborador'}</Badge>
        </div>
        <div className="tarjeta">
          <div className="text-xs text-neutral-500 mb-1">Estado</div>
          <Badge clase={persona.activo ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300' : 'bg-neutral-200 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400'}>
            {persona.activo ? 'Activo' : 'No activo'}
          </Badge>
          {persona.rol && <div className="text-sm text-neutral-500 mt-1">{persona.rol}</div>}
        </div>
        <div className="tarjeta">
          <div className="text-xs text-neutral-500 mb-1">Correo</div>
          <div className="text-sm">{persona.email || '—'}</div>
        </div>
        <div className="tarjeta">
          <div className="text-xs text-neutral-500 mb-1">Teléfono</div>
          <div className="text-sm">{persona.telefono || '—'}</div>
        </div>
      </div>

      <h2 className="!text-xl mb-3">Costos directos asignados</h2>
      {directos.length === 0 ? <Vacio>Sin costos directos asignados a esta persona.</Vacio> : (
        <Tabla columnas={['Descripción', 'Proyecto', 'Empresa', 'Monto', 'Fecha']}>
          {directos.map((c) => (
            <Fila key={c.id}>
              <Celda className="font-semibold">{c.descripcion}</Celda>
              <Celda>{c.proyecto ? <Link className="text-[color:var(--accent-from)] hover:underline" to={`/proyectos/${c.proyectoId}`}>{c.proyecto.nombre}</Link> : '—'}</Celda>
              <Celda>{c.empresa?.nombre || '—'}</Celda>
              <Celda className="font-semibold">{dinero(c.monto, c.moneda)}</Celda>
              <Celda>{fechaCorta(c.fecha)}</Celda>
            </Fila>
          ))}
        </Tabla>
      )}
    </div>
  );
}
