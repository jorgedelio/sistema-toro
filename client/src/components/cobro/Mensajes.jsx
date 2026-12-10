import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Mail, MessageCircle, Check } from 'lucide-react';
import { api, mensajeError } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Modal, Tabla, Fila, Celda, Badge, Cargando, Vacio, Aviso } from '../ui/Basicos';

// Mensajes preparados (TORO Backoffice, Fase 2B): se copian y se envían a mano;
// «Ya lo envié» los marca. Atajos: abrir WhatsApp con el texto o enviarlo por
// correo al cliente (D8). Nada sale solo.

export const CANALES = {
  CORREO: 'Correo',
  WHATSAPP: 'WhatsApp',
  WHATSAPP_CORREO: 'WhatsApp + correo',
  PROVEEDOR: 'Proveedor',
};

const TIPOS = { RECORDATORIO: 'Recordatorio', MANUAL: 'Recordatorio manual', ESTADO_CUENTA: 'Estado de cuenta', PEDIR_FACTURA: 'Pedir factura' };

const fechaHora = (f, conHora) => new Date(f).toLocaleString('es-GT', {
  timeZone: 'America/Guatemala', day: 'numeric', month: 'short', ...(conHora ? { hour: '2-digit', minute: '2-digit' } : {}),
});

// wa.me pide el número con código de país: los de 8 dígitos se toman de Guatemala.
export function enlaceWhatsApp(telefono, texto) {
  const digitos = String(telefono || '').replace(/\D/g, '');
  if (digitos.length < 8) return null;
  const numero = digitos.length === 8 ? `502${digitos}` : digitos;
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
}

async function copiar(texto) {
  try { await navigator.clipboard.writeText(texto); return true; } catch { return false; }
}

/** Invalida todo lo que muestra mensajes o la secuencia. */
export function useRefrescarCobranza() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['mensajes'] });
    qc.invalidateQueries({ queryKey: ['cobranza'] });
    qc.invalidateQueries({ queryKey: ['pendientes'] });
  };
}

/**
 * Modal de un mensaje: al abrirse copia el texto (como el Backoffice) y ofrece
 * WhatsApp, correo y «Ya lo envié». Si ya se envió, solo se lee.
 */
export function ModalMensaje({ mensaje, onCerrar }) {
  const { puede } = useAuth();
  const toast = useToast();
  const refrescar = useRefrescarCobranza();
  const [copiado, setCopiado] = useState(null);
  const enviado = !!mensaje.enviadoEn;
  const whatsapp = enlaceWhatsApp(mensaje.cliente?.telefono, mensaje.texto);
  const correo = mensaje.cliente?.email;

  useEffect(() => {
    if (!enviado) copiar(mensaje.texto).then(setCopiado);
  }, [mensaje.id, enviado, mensaje.texto]);

  const alTerminar = (d, aviso) => { toast(aviso); refrescar(); onCerrar(d); };
  const marcar = useMutation({
    mutationFn: () => api.post(`/mensajes/${mensaje.id}/enviado`).then((r) => r.data),
    onSuccess: (d) => alTerminar(d, 'Marcado como enviado'),
    onError: (e) => toast(mensajeError(e), 'error'),
  });
  const porCorreo = useMutation({
    mutationFn: () => api.post(`/mensajes/${mensaje.id}/correo`).then((r) => r.data),
    onSuccess: (d) => alTerminar(d, `Correo enviado a ${correo}`),
  });

  const canal = CANALES[mensaje.canal] || mensaje.canal;
  return (
    <Modal abierto titulo={`Mensaje para ${mensaje.para}`} onCerrar={() => onCerrar()} ancho="max-w-xl">
      <p className="text-sm text-tg-muted mb-2">
        {enviado
          ? `Enviado el ${fechaHora(mensaje.enviadoEn, true)}${mensaje.enviadoPor ? ` por ${mensaje.enviadoPor}` : ''}.`
          : copiado === false ? `Cópialo y pégalo en ${canal}.` : `Copiado. Pégalo en ${canal}.`}
      </p>
      <label className="sr-only" htmlFor={`texto-mensaje-${mensaje.id}`}>Texto del mensaje</label>
      <textarea id={`texto-mensaje-${mensaje.id}`} readOnly rows={7} className="campo w-full text-sm" value={mensaje.texto}
        onFocus={(e) => e.target.select()} />
      {porCorreo.error && <Aviso tono="danger" className="mt-3">{mensajeError(porCorreo.error)}</Aviso>}
      <div className="flex flex-wrap gap-2 mt-4">
        <button type="button" className="boton-secundario" onClick={async () => {
          const ok = await copiar(mensaje.texto);
          toast(ok ? 'Texto copiado' : 'No se pudo copiar', ok ? undefined : 'error');
        }}>
          <Copy aria-hidden="true" /> Copiar
        </button>
        {whatsapp
          ? <a className="boton-secundario" href={whatsapp} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true" /> Abrir WhatsApp</a>
          : <button type="button" className="boton-secundario" disabled title="El cliente no tiene teléfono en su ficha"><MessageCircle aria-hidden="true" /> Abrir WhatsApp</button>}
        {!enviado && puede('cobrar') && (
          <button type="button" className="boton-secundario" disabled={!correo || porCorreo.isPending}
            title={correo ? `Enviarlo ahora a ${correo}` : 'El cliente no tiene correo en su ficha'}
            onClick={() => porCorreo.mutate()}>
            <Mail aria-hidden="true" /> {porCorreo.isPending ? 'Enviando…' : 'Enviar por correo'}
          </button>
        )}
        {!enviado && puede('cobrar') && (
          <button type="button" className="boton ml-auto" disabled={marcar.isPending} onClick={() => marcar.mutate()}>
            <Check aria-hidden="true" /> Ya lo envié
          </button>
        )}
      </div>
    </Modal>
  );
}

/** Últimos mensajes preparados (40, como el Backoffice). */
export function MensajesPreparados() {
  const { puede } = useAuth();
  const [abierto, setAbierto] = useState(null);
  const { data: mensajes, isLoading, error } = useQuery({
    queryKey: ['mensajes', 'recientes'],
    queryFn: () => api.get('/mensajes', { params: { limite: 40 } }).then((r) => r.data),
  });

  if (isLoading) return <Cargando />;
  if (error) return <Aviso tono="danger">{mensajeError(error)}</Aviso>;
  if (!mensajes.length) return <Vacio>Aún no hay mensajes. El ciclo los prepara según la secuencia, o usa «Recordar ahora».</Vacio>;

  return (
    <>
      <Tabla columnas={['Mensaje', 'Para', 'Canal', 'Creado', 'Estado', '']}>
        {mensajes.map((m) => (
          <Fila key={m.id}>
            <Celda>
              <span className="font-semibold">N.º {m.id}</span>
              <div className="text-xs text-tg-muted">{TIPOS[m.tipo] || m.tipo}{/^-?\d+$/.test(m.etapa || '') ? ` · etapa ${Number(m.etapa) > 0 ? '+' : ''}${m.etapa}` : ''}</div>
            </Celda>
            <Celda>{m.para}</Celda>
            <Celda>{CANALES[m.canal] || m.canal}</Celda>
            <Celda className="whitespace-nowrap">{fechaHora(m.creadoEn)}</Celda>
            <Celda>{m.enviadoEn ? <Badge tono="success">Enviado</Badge> : <Badge tono="warning">Por enviar</Badge>}</Celda>
            <Celda className="text-right">
              {m.enviadoEn
                ? <button type="button" className="boton-secundario !py-1 !px-2 text-xs" onClick={() => setAbierto(m)}>Ver</button>
                : <button type="button" className="boton-secundario !py-1 !px-2 text-xs whitespace-nowrap" disabled={!puede('cobrar')} onClick={() => setAbierto(m)}>Copiar y marcar enviado</button>}
            </Celda>
          </Fila>
        ))}
      </Tabla>
      {abierto && <ModalMensaje mensaje={abierto} onCerrar={() => setAbierto(null)} />}
    </>
  );
}
