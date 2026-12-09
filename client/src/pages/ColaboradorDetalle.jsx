import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import { dinero, fechaCorta } from '../utils/formato';
import { Titulo, Panel, Tabla, Fila, Celda, Badge, Cargando, Volver, Datos } from '../components/ui/Basicos';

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
      <Volver to="/colaboradores">Equipo</Volver>
      <Titulo descripcion={persona.rol || undefined}>{persona.nombre}</Titulo>

      <div className="grid gap-3 lg:grid-cols-[280px_minmax(0,1fr)]">
        <Panel titulo="Ficha" className="tg-entra" style={{ '--i': 0 }}>
          <div className="flex flex-wrap gap-2 mb-4">
            <Badge tono={persona.tipo === 'PROVEEDOR' ? 'accent' : 'info'}>{TIPO_PERSONA[persona.tipo] || 'Colaborador'}</Badge>
            <Badge tono={persona.activo ? 'success' : undefined}>{persona.activo ? 'Activo' : 'No activo'}</Badge>
          </div>
          <Datos items={[
            { etiqueta: 'Correo', valor: persona.email || null },
            { etiqueta: 'Teléfono', valor: persona.telefono || null },
          ]} />
        </Panel>

        <Panel
          titulo="Costos directos asignados"
          subtitulo={directos.length ? `${directos.length} ${directos.length === 1 ? 'costo' : 'costos'}` : undefined}
          className="tg-entra"
          style={{ '--i': 1 }}
        >
          {directos.length === 0 ? <p className="text-sm text-tg-muted">Sin costos directos asignados a esta persona.</p> : (
            <Tabla plana columnas={['Descripción', 'Proyecto', 'Empresa', 'Monto', 'Fecha']}>
              {directos.map((c) => (
                <Fila key={c.id}>
                  <Celda className="font-semibold min-w-[180px]">{c.descripcion}</Celda>
                  <Celda>{c.proyecto ? <Link className="tg-enlace" to={`/proyectos/${c.proyectoId}`}>{c.proyecto.nombre}</Link> : '—'}</Celda>
                  <Celda>{c.empresa?.nombre || '—'}</Celda>
                  <Celda className="font-semibold whitespace-nowrap">{dinero(c.monto, c.moneda)}</Celda>
                  <Celda className="whitespace-nowrap">{fechaCorta(c.fecha)}</Celda>
                </Fila>
              ))}
            </Tabla>
          )}
        </Panel>
      </div>
    </div>
  );
}
