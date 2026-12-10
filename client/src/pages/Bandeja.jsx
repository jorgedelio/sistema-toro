import { useQuery } from '@tanstack/react-query';
import { mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Titulo, Cargando, Aviso } from '../components/ui/Basicos';
import { consultaPendientes, GruposPendientes, Agenda } from '../components/pendientes/Pendientes';

// Bandeja de pendientes (TORO Backoffice, Fase 2C): lo que el sistema no puede
// decidir solo, por prioridad (alta / media / baja), y la agenda de 7 días.
// El server manda solo los ítems cuya acción el usuario puede hacer.

const GRUPOS = [
  ['alta', 'Prioridad alta', 'danger'],
  ['media', 'Prioridad media', 'warning'],
  ['baja', 'Lo demás', 'info'],
];

export default function Bandeja() {
  const { puede } = useAuth();
  const puedeCobrar = puede('cobrar');
  const { data, isLoading, error } = useQuery(consultaPendientes);

  if (isLoading) return <Cargando />;
  if (error) return <Aviso tono="danger">{mensajeError(error)}</Aviso>;

  return (
    <div>
      <Titulo descripcion="Solo lo que la automatización no puede decidir por ti. Los mensajes de cobro se preparan solos: cópialos, envíalos por WhatsApp o correo y márcalos como enviados.">
        Bandeja
      </Titulo>

      <div className={`grid gap-6 items-start ${puedeCobrar ? 'xl:grid-cols-[minmax(0,1fr)_22rem]' : ''}`}>
        <div className="flex flex-col gap-6">
          {data.total === 0 && <p className="tarjeta p-4 text-sm text-tg-muted">Nada pendiente. El sistema está al día.</p>}
          <GruposPendientes items={data.items} grupos={GRUPOS} />
        </div>
        {puedeCobrar && <Agenda agenda={data.agenda} />}
      </div>
    </div>
  );
}
