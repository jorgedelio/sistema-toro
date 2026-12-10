import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { dinero } from '../utils/formato';
import { Titulo, Badge, Cargando, Aviso } from '../components/ui/Basicos';
import ModalCobro from '../components/cobro/ModalCobro';
import { ModalMensaje } from '../components/cobro/Mensajes';
import { BadgePausa } from '../components/cobro/PagosClientes';

// Bandeja de pendientes (TORO Backoffice, Fase 2C): lo que el sistema no puede
// decidir solo, por prioridad (alta / media / baja), y la agenda de 7 días.
// El server manda solo los ítems cuya acción el usuario puede hacer.

const GRUPOS = [
  ['alta', 'Prioridad alta', 'danger'],
  ['media', 'Prioridad media', 'warning'],
  ['baja', 'Lo demás', 'info'],
];
const TONO_TIPO = { Cobro: 'danger', Banco: 'danger', Gasto: 'warning', Factura: 'accent', Mensaje: 'accent', Proveedor: 'accent', Dato: 'warning', Configuración: 'warning' };
const recorte = (t, n = 170) => (t.length > n ? `${t.slice(0, n)}…` : t);

/** Consulta compartida con el contador del menú (misma clave). */
export const consultaPendientes = {
  queryKey: ['pendientes'],
  queryFn: () => api.get('/pendientes').then((r) => r.data),
};

function Item({ item, onAccion, ocupado }) {
  const { accion } = item;
  // Varios botones dicen lo mismo («Registrar cobro»): el nombre accesible suma el ítem.
  const nombre = `${accion.etiqueta}: ${recorte(item.titulo, 80)}`;
  const boton = accion.tipo === 'ir'
    ? <Link className="boton-secundario !py-1 !px-2 text-xs whitespace-nowrap" to={accion.a} aria-label={nombre}>{accion.etiqueta}</Link>
    : (
      <button type="button" className={`${item.prioridad === 'alta' ? 'boton' : 'boton-secundario'} !py-1 !px-2 text-xs whitespace-nowrap`}
        disabled={ocupado} aria-label={nombre} onClick={() => onAccion(item)}>
        {accion.etiqueta}
      </button>
    );
  return (
    <li className="flex items-start gap-3 px-4 py-3">
      <Badge tono={TONO_TIPO[item.tipo] || 'info'}>{item.tipo}</Badge>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium" title={item.titulo.length > 170 ? item.titulo : undefined}>{recorte(item.titulo)}</p>
        <p className="text-xs text-tg-muted">{item.detalle}</p>
        {item.pausa && <div className="mt-1"><BadgePausa info={{ diasMaximo: 'más de 30' }} /></div>}
      </div>
      <div className="shrink-0">{boton}</div>
    </li>
  );
}

const diaAgenda = (f) => {
  const d = new Date(f);
  return {
    semana: d.toLocaleDateString('es-GT', { weekday: 'short', timeZone: 'UTC' }).replace('.', ''),
    dia: d.toLocaleDateString('es-GT', { day: 'numeric', month: 'short', timeZone: 'UTC' }).replace('.', ''),
  };
};

function Agenda({ agenda }) {
  return (
    <section aria-labelledby="titulo-agenda">
      <h2 id="titulo-agenda" className="text-base font-semibold mb-3">Próximos 7 días</h2>
      {agenda.length === 0
        ? <p className="tarjeta p-4 text-sm text-tg-muted">Nada vence ni se emite esta semana.</p>
        : (
          <ol className="tarjeta divide-y divide-tg-line">
            {agenda.map((a) => {
              const { semana, dia } = diaAgenda(a.fecha);
              return (
                <li key={a.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <span className="w-14 shrink-0 text-center leading-tight">
                    <span className="block font-semibold capitalize">{semana}</span>
                    <span className="block text-xs text-tg-muted">{dia}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{a.titulo}</span>
                    <span className="block text-xs text-tg-muted truncate">{a.detalle}</span>
                  </span>
                  <span className="font-semibold tabular-nums whitespace-nowrap">{dinero(a.monto, a.moneda)}</span>
                </li>
              );
            })}
          </ol>
        )}
    </section>
  );
}

export default function Bandeja() {
  const toast = useToast();
  const { puede } = useAuth();
  const puedeCobrar = puede('cobrar');
  const qc = useQueryClient();
  const [cobro, setCobro] = useState(null);
  const [mensaje, setMensaje] = useState(null);
  const { data, isLoading, error } = useQuery(consultaPendientes);

  const refrescar = () => qc.invalidateQueries({ queryKey: ['pendientes'] });
  const rapida = useMutation({
    mutationFn: (item) => (item.accion.tipo === 'facturaEmitida'
      ? api.post(`/cuotas/${item.cuenta.id}/factura-emitida`)
      : api.put(`/clientes/${item.clienteId}`, { notaResuelta: true })),
    onSuccess: (_, item) => {
      toast(item.accion.tipo === 'facturaEmitida' ? 'Factura marcada como emitida' : 'Marcado como resuelto');
      refrescar();
      qc.invalidateQueries({ queryKey: ['cuotas'] });
    },
    onError: (e) => toast(mensajeError(e), 'error'),
  });

  const alAccionar = (item) => {
    if (item.accion.tipo === 'cobro') setCobro({ ...item.cuenta, proyecto: { cliente: item.cuenta.cliente } });
    else if (item.accion.tipo === 'mensaje') setMensaje(item.mensaje);
    else rapida.mutate(item);
  };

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
          {GRUPOS.map(([prioridad, titulo, tono]) => {
            const items = data.items.filter((i) => i.prioridad === prioridad);
            if (!items.length) return null;
            return (
              <section key={prioridad} aria-labelledby={`prioridad-${prioridad}`}>
                <h2 id={`prioridad-${prioridad}`} className="text-base font-semibold mb-3 flex items-center gap-2">
                  {titulo} <Badge tono={tono}>{items.length}</Badge>
                </h2>
                <ul className="tarjeta divide-y divide-tg-line">
                  {items.map((i) => (
                    <Item key={i.id} item={i} onAccion={alAccionar} ocupado={rapida.isPending && rapida.variables?.id === i.id} />
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
        {puedeCobrar && <Agenda agenda={data.agenda} />}
      </div>

      {cobro && <ModalCobro cuenta={cobro} onCerrar={() => setCobro(null)} onCobrado={refrescar} />}
      {mensaje && <ModalMensaje mensaje={mensaje} onCerrar={() => setMensaje(null)} />}
    </div>
  );
}
