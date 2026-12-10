import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Play } from 'lucide-react';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Titulo, Badge, Cargando, Vacio, Aviso, Interruptor } from '../components/ui/Basicos';

// Automatizaciones (pantalla del TORO Backoffice, Fase 2B): todas las reglas con
// su interruptor (capacidad `config`), contador y descripción; «Ejecutar ciclo
// ahora» (capacidad `ciclo`) y el registro del piloto automático. Las reglas
// viven en código; aquí solo se prenden, se apagan y se ven trabajar.

const GRUPOS = [
  ['finanzas', 'Finanzas'],
  ['ventas', 'Ventas y proyectos'],
  ['sistema', 'Sistema'],
];

const EVENTOS = {
  'cuota.pagada': 'Al saldar una cuenta por cobrar',
  'proyecto.creado': 'Al crear un proyecto',
  'cotizacion.enviada': 'Al enviar una cotización',
};
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

// Las expresiones cron están en UTC; Guatemala es UTC-6 todo el año.
function cuandoCorre(regla) {
  if (regla.orquestador) return 'Cada día desde las 6:00';
  if (regla.enCiclo) return 'En el ciclo diario';
  if (regla.trigger === 'DB_EVENT') return EVENTOS[regla.evento] || 'Al ocurrir un evento';
  if (regla.trigger !== 'CRON' || !regla.cron) return 'Al consultar la campana';
  const [min, hora, diaMes, , diaSemana] = regla.cron.split(' ');
  const h = (Number(hora) + 18) % 24;
  const a = `${h}:${String(min).padStart(2, '0')}`;
  if (diaMes !== '*') return `Cada mes, el día ${diaMes} a las ${a}`;
  if (diaSemana !== '*') return `Cada ${DIAS[Number(diaSemana)]} a las ${a}`;
  return `Cada día a las ${a}`;
}

const fechaHora = (f) => new Date(f).toLocaleString('es-GT', {
  timeZone: 'America/Guatemala', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
});

function TarjetaRegla({ regla }) {
  const { puede } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const cambiar = useMutation({
    mutationFn: (activa) => api.patch(`/automatizaciones/${regla.key}`, { activa }).then((r) => r.data),
    onSuccess: (_, activa) => {
      toast(`Regla ${activa ? 'activada' : 'desactivada'}`);
      qc.invalidateQueries({ queryKey: ['automatizaciones'] });
    },
    onError: (e) => toast(mensajeError(e), 'error'),
  });

  return (
    <article className="tarjeta p-4 flex flex-col gap-2" aria-label={regla.nombre}>
      <header className="flex items-start justify-between gap-3">
        <h3 className="font-semibold leading-snug">{regla.nombre}</h3>
        {!regla.orquestador && (
          <Interruptor activo={regla.activa} nombre={regla.nombre} deshabilitado={!puede('config') || cambiar.isPending}
            titulo={puede('config') ? undefined : 'Solo Administración prende o apaga reglas'}
            onCambiar={(activa) => cambiar.mutate(activa)} />
        )}
      </header>
      <p className="text-sm text-tg-muted">{regla.descripcion}</p>
      <div className="flex flex-wrap gap-2 mt-auto pt-1">
        <Badge tono="accent">{cuandoCorre(regla)}</Badge>
        {regla.contador > 0 && <Badge tono="success">{regla.contador} {regla.contador === 1 ? 'acción' : 'acciones'}</Badge>}
      </div>
    </article>
  );
}

function Registro() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['automatizaciones', 'registro'],
    queryFn: () => api.get('/automatizaciones/registro').then((r) => r.data),
  });
  if (isLoading) return <Cargando />;
  if (error) return <Aviso tono="danger">{mensajeError(error)}</Aviso>;
  if (!data.length) return <Vacio>Sin ejecuciones todavía.</Vacio>;
  return (
    <ol className="tarjeta divide-y divide-tg-line">
      {data.map((e) => (
        <li key={e.id} className="px-4 py-2.5 text-sm flex flex-wrap gap-x-3 gap-y-0.5">
          <time className="text-tg-muted tabular-nums whitespace-nowrap" dateTime={e.fecha}>{fechaHora(e.fecha)}</time>
          <span className="font-semibold">{e.regla}</span>
          <span className="min-w-0">{e.texto}</span>
        </li>
      ))}
    </ol>
  );
}

export default function Automatizaciones() {
  const { puede } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: ['automatizaciones'],
    queryFn: () => api.get('/automatizaciones').then((r) => r.data),
  });
  const ciclo = useMutation({
    mutationFn: () => api.post('/automatizaciones/ciclo').then((r) => r.data),
    onSuccess: (d) => {
      toast(d.fallidas ? `${d.mensaje} · ${d.fallidas} con error (ver registro)` : d.mensaje, d.fallidas ? 'error' : undefined);
      for (const clave of ['automatizaciones', 'mensajes', 'cobranza']) qc.invalidateQueries({ queryKey: [clave] });
    },
    onError: (e) => toast(mensajeError(e), 'error'),
  });

  if (isLoading) return <Cargando />;
  if (error) return <Aviso tono="danger">{mensajeError(error)}</Aviso>;

  const visibles = data.reglas;
  const activas = visibles.filter((r) => !r.orquestador && r.activa).length;
  const total = visibles.filter((r) => !r.orquestador).length;
  const { automatico, ultimo } = data.ciclo;

  return (
    <div>
      <Titulo
        descripcion="Lo que el sistema hace solo. Las reglas viven en el código; aquí se prenden, se apagan y se ve qué hicieron."
        accion={puede('ciclo') && (
          <button type="button" className="boton" disabled={ciclo.isPending} onClick={() => ciclo.mutate()}>
            <Play aria-hidden="true" /> {ciclo.isPending ? 'Ejecutando…' : 'Ejecutar ciclo ahora'}
          </button>
        )}
      >
        Automatizaciones
      </Titulo>

      <p className="text-sm text-tg-muted mb-6 flex flex-wrap items-center gap-2">
        <Badge tono={automatico ? 'success' : 'warning'}>{automatico ? 'Ciclo diario activo' : 'Ciclo diario apagado'}</Badge>
        <span>
          {activas} de {total} reglas activas · {automatico
            ? 'el ciclo financiero corre solo cada día desde las 6:00'
            : 'en este servidor el ciclo financiero no corre solo (FINANZAS_CICLO_ENABLED); ejecútalo a mano'}
          {' '}· último ciclo: {ultimo ? fechaHora(ultimo) : 'nunca'}
        </span>
      </p>

      {GRUPOS.map(([grupo, titulo]) => {
        const reglas = visibles.filter((r) => r.grupo === grupo);
        if (!reglas.length) return null;
        return (
          <section key={grupo} className="mb-8" aria-labelledby={`grupo-${grupo}`}>
            <h2 id={`grupo-${grupo}`} className="text-base font-semibold mb-3">{titulo}</h2>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {reglas.map((r) => <TarjetaRegla key={r.key} regla={r} />)}
            </div>
          </section>
        );
      })}

      <h2 className="text-base font-semibold mb-3">Registro del piloto automático</h2>
      <Registro />
    </div>
  );
}
