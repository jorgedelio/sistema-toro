import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { dinero, fechaDia } from '../../utils/formato';
import { Copy, Download, MessageSquareText } from 'lucide-react';
import { Modal, Aviso, Cargando, Vacio } from '../ui/Basicos';
import { dibujarCobro, textoCobro, nombreArchivo } from './dibujoCobro';

// Datos de depósito, WhatsApp y mensaje del equipo (Configuración → Finanzas).
export function useFinanzasCobro() {
  const { data } = useQuery({ queryKey: ['config-finanzas'], queryFn: () => api.get('/config/finanzas').then((r) => r.data) });
  return {
    cargado: !!data,
    deposito: data?.deposito || null,
    depositoCompleto: !!data?.depositoCompleto,
    whatsapp: data?.cobroWhatsapp || '',
    mensaje: data?.mensajeEquipo || data?.mensajeEquipoDefault || '',
  };
}

// El logo llega por el API (mismo origen vía blob): así el lienzo no queda
// «contaminado» y toBlob / copiar imagen funcionan.
export function useLogoImagen(cliente) {
  const { data: blob } = useQuery({
    queryKey: ['cliente-logo-img', cliente.id, cliente.logoVersion],
    queryFn: () => api.get(`/clientes/${cliente.id}/logo`, { responseType: 'blob', params: { v: cliente.logoVersion } }).then((r) => r.data),
    enabled: !!cliente.logoVersion,
    staleTime: 5 * 60 * 1000,
  });
  const [img, setImg] = useState(null);
  useEffect(() => {
    if (!blob) { setImg(null); return undefined; }
    const url = URL.createObjectURL(blob);
    const i = new Image();
    let vivo = true;
    i.onload = () => vivo && setImg(i);
    i.onerror = () => vivo && setImg(null);
    i.src = url;
    return () => { vivo = false; URL.revokeObjectURL(url); };
  }, [blob]);
  return { img };
}

/** Lienzo con la imagen de cobro; se redibuja cuando cambian los datos. */
export function LienzoCobro({ cliente, cuentas, mensaje, finanzas, logo, lienzoRef, className = '' }) {
  const propio = useRef(null);
  const ref = lienzoRef || propio;
  useEffect(() => {
    let vivo = true;
    // Espera las fuentes de la página (Poppins) para medir el texto bien.
    (document.fonts?.ready || Promise.resolve()).then(() => {
      if (!vivo || !ref.current || !cuentas.length) return;
      dibujarCobro(ref.current, cliente, cuentas, mensaje, { deposito: finanzas.deposito, whatsapp: finanzas.whatsapp, logo });
    });
    return () => { vivo = false; };
  }, [cliente, cuentas, mensaje, finanzas.deposito, finanzas.whatsapp, logo, ref]);
  return (
    <canvas ref={ref} width={1080} height={1350} role="img" aria-label={`Imagen de cobro de ${cliente.nombre}`}
      className={`w-full h-auto rounded-xl shadow-lg bg-white ${className}`} />
  );
}

/** Copiar imagen / Descargar / Copiar texto, con los avisos del Backoffice. */
export function useAccionesImagen() {
  const toast = useToast();
  return {
    // ClipboardItem con una promesa creada en el mismo clic: así funciona
    // también en Safari, que exige el gesto del usuario.
    copiarImagen: (canvas) => {
      try {
        const png = new Promise((ok, mal) => canvas.toBlob((b) => (b ? ok(b) : mal(new Error('sin imagen'))), 'image/png'));
        navigator.clipboard.write([new ClipboardItem({ 'image/png': png })])
          .then(() => toast('Imagen copiada: pégala en WhatsApp'))
          .catch(() => toast('Tu navegador no deja copiar imágenes; usa Descargar', 'error'));
      } catch {
        toast('Tu navegador no deja copiar imágenes; usa Descargar', 'error');
      }
    },
    descargar: (canvas, cliente) => {
      canvas.toBlob((b) => {
        if (!b) return toast('No se pudo generar la imagen', 'error');
        const a = document.createElement('a');
        a.href = URL.createObjectURL(b);
        a.download = nombreArchivo(cliente);
        document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        toast('Imagen descargada');
      }, 'image/png');
    },
    copiarTexto: async (cliente, cuentas, deposito) => {
      try { await navigator.clipboard.writeText(textoCobro(cliente, cuentas, deposito)); toast('Texto copiado'); } catch { toast('No se pudo copiar', 'error'); }
    },
  };
}

export const monedaUnica = (cuentas) => new Set(cuentas.map((c) => c.moneda)).size <= 1;

export function AvisoDeposito({ finanzas }) {
  if (!finanzas.cargado || finanzas.depositoCompleto) return null;
  return (
    <Aviso tono="warning" className="mb-3">
      Faltan los datos para depositar. Complétalos en <Link className="tg-enlace" to="/configuracion">Configuración → Finanzas</Link>.
    </Aviso>
  );
}

/**
 * Modal «Imagen de cobro · cliente»: elegir cuentas, editar el mensaje y
 * copiar / descargar. Recibe el clienteId y pide sus cuentas abiertas.
 */
export function ModalImagenCobro({ clienteId, onCerrar }) {
  const { data, isLoading } = useQuery({
    queryKey: ['cobranza', 'imagenes', clienteId],
    queryFn: () => api.get('/cobranza/imagenes', { params: { clienteId } }).then((r) => r.data),
  });
  const grupo = data?.[0];
  return (
    <Modal abierto titulo={`Imagen de cobro${grupo ? ` · ${grupo.cliente.nombre}` : ''}`} onCerrar={onCerrar} ancho="max-w-5xl">
      {isLoading ? <Cargando /> : !grupo ? <Vacio>Este cliente no tiene saldo pendiente.</Vacio> : <ContenidoModal grupo={grupo} />}
    </Modal>
  );
}

function ContenidoModal({ grupo }) {
  const { cliente } = grupo;
  const finanzas = useFinanzasCobro();
  const { img } = useLogoImagen(cliente);
  const acciones = useAccionesImagen();
  const lienzo = useRef(null);
  const [elegidas, setElegidas] = useState(() => new Set(grupo.cuentas.map((c) => c.id)));
  const [mensaje, setMensaje] = useState(null);
  const msg = (mensaje ?? finanzas.mensaje).trim() || finanzas.mensaje;
  const cuentas = grupo.cuentas.filter((c) => elegidas.has(c.id));
  const unaMoneda = monedaUnica(cuentas);
  const alternar = (id) => setElegidas((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const listo = cuentas.length > 0 && unaMoneda;

  return (
    <div>
      <AvisoDeposito finanzas={finanzas} />
      <div className="grid md:grid-cols-2 gap-5 items-start">
        <div>
          {listo
            ? <LienzoCobro cliente={cliente} cuentas={cuentas} mensaje={msg} finanzas={finanzas} logo={img} lienzoRef={lienzo} />
            : <Vacio>{cuentas.length ? 'Elige cuentas de una sola moneda.' : 'Elige al menos una cuenta.'}</Vacio>}
        </div>
        <div className="space-y-3">
          <fieldset>
            <legend className="etiqueta">Cuentas a incluir</legend>
            <ul className="space-y-1.5">
              {grupo.cuentas.map((c) => (
                <li key={c.id}>
                  <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" className="mt-1" checked={elegidas.has(c.id)} onChange={() => alternar(c.id)} />
                    <span>N.º {c.id} · {c.concepto} · <strong>{dinero(c.saldo, c.moneda)}</strong>
                      <span className="text-tg-muted"> · vence {fechaDia(c.fechaVencimiento)}</span></span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
          <label className="block">
            <span className="etiqueta">Mensaje del equipo</span>
            <textarea className="campo" rows={5} maxLength={400} value={mensaje ?? finanzas.mensaje} onChange={(e) => setMensaje(e.target.value)} />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="boton" disabled={!listo} onClick={() => acciones.descargar(lienzo.current, cliente)}><Download aria-hidden="true" /> Descargar imagen</button>
            <button type="button" className="boton-secundario" disabled={!listo} onClick={() => acciones.copiarImagen(lienzo.current)}><Copy aria-hidden="true" /> Copiar imagen</button>
            <button type="button" className="boton-secundario" disabled={!listo} onClick={() => acciones.copiarTexto(cliente, cuentas, finanzas.deposito)}><MessageSquareText aria-hidden="true" /> Copiar texto</button>
          </div>
          <p className="text-xs text-tg-muted">Pega la imagen en el chat de WhatsApp del cliente. Si tu navegador no deja copiar imágenes, descárgala y adjúntala.</p>
        </div>
      </div>
    </div>
  );
}
