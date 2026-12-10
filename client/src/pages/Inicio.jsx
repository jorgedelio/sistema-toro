import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Wallet, AlertTriangle, HandCoins, Repeat } from 'lucide-react';
import { api, mensajeError } from '../api/client';
import { dinero, ETAPAS_PRODUCCION } from '../utils/formato';
import { Titulo, Badge, Cargando, Aviso } from '../components/ui/Basicos';
import KpiCard from '../components/ui/KpiCard';
import { consultaPendientes, GruposPendientes, Agenda } from '../components/pendientes/Pendientes';

// Inicio «dossier» (TORO Backoffice, Fase 5): saludo, frase de situación,
// cuatro cifras, lo que hay que hacer por prioridad, agenda de 7 días,
// entregas de producción y clientes con saldo. El server decide qué parte
// ve cada rol: los montos solo llegan a quien cobra.

const GRUPOS = [
  ['alta', 'Urgente', 'danger'],
  ['media', 'Esta semana', 'warning'],
  ['baja', 'Cuando puedas', 'info'],
];
const ETAPAS = Object.fromEntries(ETAPAS_PRODUCCION.map((e) => [e.id, e.nombre]));

const cuando = (n) => (n === 0 ? 'hoy' : n === 1 ? 'mañana' : n === -1 ? 'ayer' : n < 0 ? `hace ${-n} d` : `en ${n} d`);
const fechaLarga = (dia) => {
  const t = new Date(`${dia}T12:00:00`).toLocaleDateString('es-GT', { weekday: 'long', day: 'numeric', month: 'long' });
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const nombreMes = (dia) => new Date(`${dia}T12:00:00`).toLocaleDateString('es-GT', { month: 'long' });

function Entregas({ entregas }) {
  return (
    <section aria-labelledby="titulo-entregas">
      <h2 id="titulo-entregas" className="!text-base !font-semibold !leading-snug !tracking-normal mb-3">Entregas de producción</h2>
      {entregas.length === 0
        ? <p className="tarjeta p-4 text-sm text-tg-muted">Nada por entregar en los próximos 7 días.</p>
        : (
          <ul className="tarjeta divide-y divide-tg-line">
            {entregas.map((u) => (
              <li key={u.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <span className="min-w-0 flex-1">
                  <Link to={`/proyectos/${u.proyecto.id}`} className="block font-medium truncate hover:underline">{u.nombre}</Link>
                  <span className="block text-xs text-tg-muted truncate">{[u.cliente, u.proyecto.nombre, ETAPAS[u.etapa] || u.etapa].filter(Boolean).join(' · ')}</span>
                </span>
                {u.dias < 0
                  ? <Badge tono="danger">Atrasada {cuando(u.dias)}</Badge>
                  : <span className="text-xs text-tg-muted whitespace-nowrap">{cuando(u.dias)}</span>}
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}

function ClientesConSaldo({ clientes }) {
  return (
    <section aria-labelledby="titulo-saldos">
      <h2 id="titulo-saldos" className="!text-base !font-semibold !leading-snug !tracking-normal mb-3">Clientes con saldo</h2>
      {clientes.length === 0
        ? <p className="tarjeta p-4 text-sm text-tg-muted">Nadie debe nada.</p>
        : (
          <ul className="tarjeta divide-y divide-tg-line">
            {clientes.map((c) => (
              <li key={c.cliente.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <span className="min-w-0 flex-1">
                  <Link to={`/clientes/${c.cliente.id}`} className="block font-medium truncate hover:underline">{c.cliente.nombre}</Link>
                  <span className="block text-xs">
                    {c.vencido > 0
                      ? <span className="text-tg-danger font-medium">{dinero(c.vencido)} vencido</span>
                      : <span className="text-tg-muted">{c.proxima ? `vence ${cuando(c.proxima.dias)}` : ''}</span>}
                  </span>
                </span>
                <span className="font-semibold tabular-nums whitespace-nowrap">{dinero(c.saldo)}</span>
              </li>
            ))}
          </ul>
        )}
      <p className="mt-2 text-sm"><Link to="/cobranza" className="tg-enlace">Ver el estado de cada cliente</Link></p>
    </section>
  );
}

export default function Inicio() {
  const inicio = useQuery({ queryKey: ['inicio'], queryFn: () => api.get('/inicio').then((r) => r.data) });
  const pendientes = useQuery(consultaPendientes);

  if (inicio.isLoading || pendientes.isLoading) return <Cargando />;
  const error = inicio.error || pendientes.error;
  if (error) return <Aviso tono="danger">{mensajeError(error)}</Aviso>;

  const d = inicio.data;
  const { items, agenda } = pendientes.data;
  const urgentes = items.filter((i) => i.prioridad === 'alta').length;
  const k = d.cifras;

  return (
    <div>
      <Titulo
        descripcion={d.verMontos ? d.frase : `${items.length ? `Tienes ${items.length} ${items.length === 1 ? 'pendiente' : 'pendientes'}.` : 'Nada pendiente: todo está al día.'}`}
        accion={<span className="text-sm text-tg-muted">{fechaLarga(d.fecha)}{urgentes ? ` · ${urgentes} ${urgentes === 1 ? 'urgente' : 'urgentes'}` : ''}</span>}
      >
        {d.saludo}{d.nombre ? `, ${d.nombre}` : ''}
      </Titulo>

      {d.verMontos && k && (
        <div className="grid grid-cols-1 min-[480px]:grid-cols-2 xl:grid-cols-4 gap-3 mb-6">
          <KpiCard titulo="Por cobrar" Icono={Wallet} valor={dinero(k.porCobrar)}
            sub={`${k.cuentasAbiertas} ${k.cuentasAbiertas === 1 ? 'cuenta abierta' : 'cuentas abiertas'}`} className="tg-entra" style={{ '--i': 0 }} />
          <KpiCard titulo="Vencido" Icono={AlertTriangle} valor={dinero(k.vencido)} tono={k.vencido > 0 ? 'naranja' : undefined}
            sub={`${k.cuentasVencidas} ${k.cuentasVencidas === 1 ? 'cuenta' : 'cuentas'}`} className="tg-entra" style={{ '--i': 1 }} />
          <KpiCard titulo={`Cobrado en ${nombreMes(d.fecha)}`} Icono={HandCoins} valor={dinero(k.cobradoMes)}
            sub="cobros registrados" className="tg-entra" style={{ '--i': 2 }} />
          <KpiCard titulo="Ingreso mensual" Icono={Repeat} valor={dinero(k.ingresoMensual)} tono="vino"
            sub={`+${dinero(k.ingresoPorArrancar)} por arrancar`} className="tg-entra" style={{ '--i': 3 }} />
        </div>
      )}

      <div className="grid gap-6 items-start xl:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-labelledby="titulo-hacer" className="flex flex-col gap-5">
          <h2 id="titulo-hacer" className="!text-lg !font-semibold !leading-snug">Lo que tienes que hacer · {items.length}</h2>
          {items.length === 0
            ? <p className="tarjeta p-4 text-sm text-tg-muted">Todo al día. Nada pendiente.</p>
            : <GruposPendientes items={items} grupos={GRUPOS} limites={{ baja: 8 }} nivel={3} />}
        </section>
        <div className="flex flex-col gap-6">
          {d.verMontos && <Agenda agenda={agenda} />}
          <Entregas entregas={d.produccion} />
          {d.verMontos && <ClientesConSaldo clientes={d.clientesConSaldo} />}
        </div>
      </div>
    </div>
  );
}
