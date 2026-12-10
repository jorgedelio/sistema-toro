import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, mensajeError } from '../../api/client';
import { dinero, fechaDia } from '../../utils/formato';
import { Tabla, Fila, Celda, Badge, Cargando, Vacio, Aviso } from '../ui/Basicos';
import ModalCobro from './ModalCobro';

// Vista «Clientes y pagos» del TORO Backoffice (Fase 2D): cifras del mes por
// cliente y su estado. «Pausar» = alguna cuenta vencida hace más de 30 días
// (se deriva en el server; aparece y desaparece sola).

export const ESTADOS_CLIENTE = {
  PAUSAR: ['Pausar', 'danger'],
  VENCIDO: ['Vencido', 'danger'],
  ABONADO: ['Abonado', 'warning'],
  PENDIENTE: ['Pendiente', 'info'],
  AL_DIA: ['Al día', 'success'],
  SIN_CUENTAS: ['Sin cuentas', undefined],
};

/** Clientes en «Pausar» (Map id → { nombre, diasMaximo }); sin montos, lo ve cualquiera. */
export function useClientesEnPausa() {
  const { data } = useQuery({
    queryKey: ['clientes-en-pausa'],
    queryFn: () => api.get('/clientes/en-pausa').then((r) => r.data),
    staleTime: 5 * 60 * 1000,
  });
  return new Map((data || []).map((c) => [c.id, c]));
}

export function BadgePausa({ info }) {
  if (!info) return null;
  return (
    <span title={`Tiene una cuenta con ${info.diasMaximo} días vencida: no seguir entregando sin el visto bueno de Gerencia`}>
      <Badge tono="danger">Pausar</Badge>
    </span>
  );
}

const Q = (n) => dinero(n, 'GTQ');

export default function PagosClientes() {
  const navigate = useNavigate();
  const [cobro, setCobro] = useState(null);
  const { data, isLoading, error } = useQuery({
    queryKey: ['clientes-pagos'],
    queryFn: () => api.get('/clientes/pagos').then((r) => r.data),
  });
  if (isLoading) return <Cargando />;
  if (error) return <Aviso tono="danger">{mensajeError(error)}</Aviso>;

  const suma = (campo) => data.reduce((s, f) => s + f[campo], 0);
  const conFee = data.filter((f) => f.fee > 0).length;
  const porArrancar = data.filter((f) => f.feePorArrancar > 0).length;
  const filas = data.filter((f) => f.estado !== 'SIN_CUENTAS' || f.fee > 0 || f.feePorArrancar > 0);

  return (
    <div>
      <p className="text-sm text-tg-muted mb-4">
        Este mes: cobrado <strong className="text-tg-ink">{Q(suma('cobradoMes'))}</strong> de{' '}
        <strong className="text-tg-ink">{Q(suma('generadoMes'))}</strong> generado · por cobrar{' '}
        <strong className="text-tg-ink">{Q(suma('saldo'))}</strong>, vencido{' '}
        <strong className="text-tg-ink">{Q(suma('vencido'))}</strong> · {conFee} con fee activo
        {porArrancar > 0 ? `, ${porArrancar} por arrancar` : ''}. Montos en quetzales.
      </p>
      {filas.length === 0 ? <Vacio>Ningún cliente tiene cuentas ni fees.</Vacio> : (
        <Tabla columnas={['Cliente', 'Fee mensual', 'Cobrado del mes', 'Saldo', 'Próximo cobro', 'Último pago', 'Estado', '']}>
          {filas.map((f) => {
            const [estado, tono] = ESTADOS_CLIENTE[f.estado];
            return (
              <Fila key={f.cliente.id} onClick={() => navigate(`/clientes/${f.cliente.id}`)}>
                <Celda className="font-semibold">{f.cliente.nombre}</Celda>
                <Celda className="tabular-nums whitespace-nowrap">
                  {f.fee ? Q(f.fee) : '—'}
                  {f.feePorArrancar > 0 && <span className="block text-xs text-tg-muted">+{Q(f.feePorArrancar)} por arrancar</span>}
                </Celda>
                <Celda className="tabular-nums whitespace-nowrap">
                  {f.generadoMes ? <>{Q(f.cobradoMes)} <span className="text-xs text-tg-muted">de {Q(f.generadoMes)}</span></> : '—'}
                </Celda>
                <Celda className="tabular-nums whitespace-nowrap">
                  {f.saldo ? Q(f.saldo) : '—'}
                  {f.vencido > 0 && <span className="block text-xs text-tg-danger font-semibold">{Q(f.vencido)} vencido</span>}
                </Celda>
                <Celda className="whitespace-nowrap">
                  {f.proximo ? <>{fechaDia(f.proximo.fecha)}<span className="block text-xs text-tg-muted">{dinero(f.proximo.saldo, f.proximo.moneda)}</span></> : '—'}
                </Celda>
                <Celda className="whitespace-nowrap">
                  {f.ultimoPago ? <>{fechaDia(f.ultimoPago.fecha)}<span className="block text-xs text-tg-muted">{dinero(f.ultimoPago.monto, f.ultimoPago.moneda)}</span></> : '—'}
                </Celda>
                <Celda><Badge tono={tono}>{estado}</Badge></Celda>
                <Celda>
                  {f.proximo && (
                    <button type="button" className="boton-secundario !py-1 !px-2 text-xs whitespace-nowrap"
                      aria-label={`Registrar cobro de ${f.cliente.nombre}, cuenta N.º ${f.proximo.id}`}
                      onClick={(e) => { e.stopPropagation(); setCobro({ id: f.proximo.id, saldo: f.proximo.saldo, moneda: f.proximo.moneda, proyecto: { cliente: f.cliente } }); }}>
                      Registrar cobro
                    </button>
                  )}
                </Celda>
              </Fila>
            );
          })}
        </Tabla>
      )}
      {cobro && <ModalCobro cuenta={cobro} onCerrar={() => setCobro(null)} />}
    </div>
  );
}
