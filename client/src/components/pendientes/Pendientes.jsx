import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { dinero } from '../../utils/formato';
import { Badge } from '../ui/Basicos';
import ModalCobro from '../cobro/ModalCobro';
import { ModalMensaje } from '../cobro/Mensajes';
import { BadgePausa } from '../cobro/PagosClientes';

// Pendientes de la Bandeja (TORO Backoffice, F16) y agenda de 7 días (F17).
// Los comparten la Bandeja y el Inicio: misma consulta, mismos ítems y las
// mismas acciones (registrar cobro, copiar mensaje, marcar factura…).

export const TONO_TIPO = { Cobro: 'danger', Banco: 'danger', Gasto: 'warning', Factura: 'accent', Mensaje: 'accent', Proveedor: 'accent', Dato: 'warning', Configuración: 'warning' };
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

/**
 * Ítems agrupados por prioridad, con sus acciones. `grupos` = [[prioridad,
 * título, tono]]; `limites` = { prioridad: máximo } (el resto, enlace a la Bandeja).
 */
export function GruposPendientes({ items, grupos, limites = {}, nivel = 2 }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [cobro, setCobro] = useState(null);
  const [mensaje, setMensaje] = useState(null);
  const refrescar = () => {
    qc.invalidateQueries({ queryKey: ['pendientes'] });
    qc.invalidateQueries({ queryKey: ['inicio'] });
  };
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
  const H = `h${nivel}`;

  return (
    <>
      {grupos.map(([prioridad, titulo, tono]) => {
        const suyos = items.filter((i) => i.prioridad === prioridad);
        if (!suyos.length) return null;
        const limite = limites[prioridad] ?? Infinity;
        return (
          <section key={prioridad} aria-labelledby={`prioridad-${prioridad}`}>
            <H id={`prioridad-${prioridad}`} className="!text-base !font-semibold !leading-snug !tracking-normal mb-3 flex items-center gap-2">
              {titulo} <Badge tono={tono}>{suyos.length}</Badge>
            </H>
            <ul className="tarjeta divide-y divide-tg-line">
              {suyos.slice(0, limite).map((i) => (
                <Item key={i.id} item={i} onAccion={alAccionar} ocupado={rapida.isPending && rapida.variables?.id === i.id} />
              ))}
            </ul>
            {suyos.length > limite && (
              <p className="mt-2 text-sm"><Link to="/bandeja" className="tg-enlace">Ver los {suyos.length} en la Bandeja</Link></p>
            )}
          </section>
        );
      })}
      {cobro && <ModalCobro cuenta={cobro} onCerrar={() => setCobro(null)} onCobrado={refrescar} />}
      {mensaje && <ModalMensaje mensaje={mensaje} onCerrar={() => setMensaje(null)} />}
    </>
  );
}

const diaAgenda = (f) => {
  const d = new Date(f);
  return {
    semana: d.toLocaleDateString('es-GT', { weekday: 'short', timeZone: 'UTC' }).replace('.', ''),
    dia: d.toLocaleDateString('es-GT', { day: 'numeric', month: 'short', timeZone: 'UTC' }).replace('.', ''),
  };
};

export function Agenda({ agenda }) {
  return (
    <section aria-labelledby="titulo-agenda">
      <h2 id="titulo-agenda" className="!text-base !font-semibold !leading-snug !tracking-normal mb-3">Próximos 7 días</h2>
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
