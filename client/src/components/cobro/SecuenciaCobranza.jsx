import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { BellRing } from 'lucide-react';
import { api, mensajeError } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { dinero, fechaDia } from '../../utils/formato';
import { Tabla, Fila, Celda, Badge, Cargando, Vacio, Aviso } from '../ui/Basicos';
import { ModalMensaje, useRefrescarCobranza } from './Mensajes';

// Tabla de la secuencia de cobranza (pantalla Cobranza del Backoffice): cuentas
// abiertas por vencimiento, las cinco etapas (relleno = preparada, resaltada =
// debida), el siguiente paso y «Recordar ahora». La secuencia y el siguiente
// paso los calcula el server (services/mensajes.js).

const rotulo = (etapa) => (etapa > 0 ? `+${etapa}` : etapa < 0 ? `−${-etapa}` : '0');
const describir = (e) => `${rotulo(e.etapa)} días: ${e.preparada ? 'preparado' : e.debida ? 'pendiente de preparar' : 'aún no'}`;

function Etapas({ etapas }) {
  return (
    <ol className="flex gap-1" aria-label={`Secuencia: ${etapas.map(describir).join('; ')}`}>
      {etapas.map((e) => (
        <li key={e.etapa} aria-hidden="true" title={describir(e)}
          className={`inline-grid place-items-center min-w-[2.25rem] h-6 px-1.5 rounded-full text-xs font-semibold tabular-nums border ${
            e.preparada ? 'bg-tg-primary text-tg-primary-ink border-tg-primary'
              : e.debida ? 'border-2 border-tg-accent text-tg-accent-text bg-tg-accent/10'
                : 'border-tg-line text-tg-muted'}`}>
          {rotulo(e.etapa)}
        </li>
      ))}
    </ol>
  );
}

function Vence({ cuenta }) {
  const { late } = cuenta;
  return (
    <span className="flex flex-col items-start gap-1 whitespace-nowrap">
      {fechaDia(cuenta.fechaVencimiento)}
      {late > 0 ? <Badge tono="danger">{late} d vencida</Badge>
        : late === 0 ? <Badge tono="warning">vence hoy</Badge>
          : <Badge tono="info">en {-late} d</Badge>}
    </span>
  );
}

export default function SecuenciaCobranza() {
  const { puede } = useAuth();
  const toast = useToast();
  const refrescar = useRefrescarCobranza();
  const [mensaje, setMensaje] = useState(null);
  const { data: cuentas, isLoading, error } = useQuery({
    queryKey: ['cobranza', 'secuencia'],
    queryFn: () => api.get('/cobranza/secuencia').then((r) => r.data),
  });
  const recordar = useMutation({
    mutationFn: (id) => api.post(`/cobranza/cuentas/${id}/recordar`).then((r) => r.data),
    // Abre el mensaje recién preparado: copiarlo es el siguiente paso.
    onSuccess: (d, id) => {
      refrescar();
      const cuenta = cuentas.find((c) => c.id === id);
      setMensaje({ ...d.mensaje, cliente: cuenta?.cliente });
    },
    onError: (e) => toast(mensajeError(e), 'error'),
  });

  if (isLoading) return <Cargando />;
  if (error) return <Aviso tono="danger">{mensajeError(error)}</Aviso>;
  if (!cuentas.length) return <Vacio>No hay cuentas abiertas.</Vacio>;

  return (
    <>
      <Tabla columnas={['Cuenta', 'Cliente', 'Vence', 'Saldo', 'Secuencia', 'Siguiente paso', '']}>
        {cuentas.map((c) => (
          <Fila key={c.id}>
            <Celda>
              <span className="font-semibold">N.º {c.id}</span>
              <div className="text-xs text-tg-muted max-w-[14rem] truncate" title={c.concepto}>{c.concepto}</div>
            </Celda>
            <Celda>
              <Link className="tg-enlace" to={`/clientes/${c.cliente.id}`}>{c.cliente.nombre}</Link>
              {c.cliente.contacto && <div className="text-xs text-tg-muted">{c.cliente.contacto}</div>}
            </Celda>
            <Celda><Vence cuenta={c} /></Celda>
            <Celda className="text-right tabular-nums whitespace-nowrap">{dinero(c.saldo, c.moneda)}</Celda>
            <Celda><Etapas etapas={c.etapas} /></Celda>
            <Celda className={`text-sm ${c.siguientePaso.startsWith('Escalar') ? 'text-tg-danger font-semibold' : 'text-tg-muted'}`}>{c.siguientePaso}</Celda>
            <Celda className="text-right">
              <button type="button" className="boton-secundario !py-1 !px-2 text-xs whitespace-nowrap"
                aria-label={`Recordar ahora la cuenta N.º ${c.id}`} title="Prepara un recordatorio por WhatsApp ya, sin tocar la secuencia"
                disabled={!puede('cobrar') || recordar.isPending} onClick={() => recordar.mutate(c.id)}>
                <BellRing aria-hidden="true" /> Recordar
              </button>
            </Celda>
          </Fila>
        ))}
      </Tabla>
      {mensaje && <ModalMensaje mensaje={mensaje} onCerrar={() => setMensaje(null)} />}
    </>
  );
}
