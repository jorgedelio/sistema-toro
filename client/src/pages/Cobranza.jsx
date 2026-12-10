import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { dinero } from '../utils/formato';
import { ivaDeSaldo } from '../utils/fiscal';
import { Copy, Download, MessageSquareText, Palette, ListChecks } from 'lucide-react';
import { Titulo, Badge, Cargando, Vacio, Aviso } from '../components/ui/Basicos';
import {
  useFinanzasCobro, useLogoImagen, useAccionesImagen, LienzoCobro, ModalImagenCobro, monedaUnica,
} from '../components/cobro/ImagenCobro';

// Cobranza (TORO Backoffice). Hoy: Imágenes de cobro. La secuencia de
// recordatorios y los mensajes preparados llegan en la Fase 2B.
// TODO(backoffice F2B): pestañas Mensajes y Estados de cuenta.
const mesActual = () => new Date().toLocaleDateString('es-GT', { month: 'long', year: 'numeric' });
// Día calendario de Guatemala (UTC-6, sin horario de verano).
const diaGT = (ms) => Math.floor((ms - 6 * 3600000) / 86400000);
const vencida = (f) => diaGT(new Date(f).getTime()) < diaGT(Date.now());

function Paso({ n }) {
  return <span aria-hidden="true" className="inline-grid place-items-center w-7 h-7 rounded-full bg-tg-primary text-tg-primary-ink text-sm font-semibold shrink-0">{n}</span>;
}

export default function Cobranza() {
  const { puede } = useAuth();
  const finanzas = useFinanzasCobro();
  const [modal, setModal] = useState(null);
  const { data: grupos, isLoading, error } = useQuery({
    queryKey: ['cobranza', 'imagenes'],
    queryFn: () => api.get('/cobranza/imagenes').then((r) => r.data),
    enabled: puede('cobrar'),
  });

  if (!puede('cobrar')) return <Vacio>Tu rol no permite ver la cobranza.</Vacio>;
  if (isLoading) return <Cargando />;

  return (
    <div>
      <Titulo descripcion={<>Las imágenes se arman solas con el mes actual (<strong>{mesActual()}</strong>) y lo que debe cada cliente. Solo copia la imagen y pégala en el chat de WhatsApp.</>}>
        Cobranza
      </Titulo>
      {error && <Aviso tono="danger" className="mb-3">{mensajeError(error)}</Aviso>}

      <section className="tarjeta p-4 mb-6" aria-labelledby="paso-deposito">
        <div className="flex flex-wrap items-center gap-3">
          <Paso n={1} />
          <h2 id="paso-deposito" className="text-base font-semibold">Tus datos para depositar</h2>
          {finanzas.depositoCompleto
            ? <><Badge tono="success">Listos</Badge><span className="text-sm text-tg-muted">{[finanzas.deposito?.banco, finanzas.deposito?.numeroCuenta, finanzas.deposito?.aNombreDe].filter(Boolean).join(' · ')}</span></>
            : <Badge tono="danger">Faltan datos</Badge>}
          <span className="ml-auto text-sm">
            {puede('config')
              ? <Link className="tg-enlace" to="/configuracion">Editar datos y mensaje en Configuración → Finanzas</Link>
              : <span className="text-tg-muted">Solo Administración puede cambiarlos.</span>}
          </span>
        </div>
      </section>

      <h2 className="text-base font-semibold mb-3 flex items-center gap-3">
        <Paso n={2} />
        Copia la imagen y envíala · {grupos.length} {grupos.length === 1 ? 'cliente' : 'clientes'} con saldo
      </h2>
      {grupos.length === 0
        ? <Vacio>Ningún cliente tiene saldo pendiente. ¡Todo cobrado!</Vacio>
        : (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {grupos.map((g) => <TarjetaCliente key={g.cliente.id} grupo={g} finanzas={finanzas} onElegir={() => setModal(g.cliente.id)} />)}
          </div>
        )}

      {modal && <ModalImagenCobro clienteId={modal} onCerrar={() => setModal(null)} />}
    </div>
  );
}

function TarjetaCliente({ grupo, finanzas, onElegir }) {
  const { cliente, cuentas } = grupo;
  const qc = useQueryClient();
  const toast = useToast();
  const { puede } = useAuth();
  const { img } = useLogoImagen(cliente);
  const acciones = useAccionesImagen();
  const lienzo = useRef(null);
  const unaMoneda = monedaUnica(cuentas);
  const total = cuentas.reduce((t, c) => t + Number(c.saldo), 0);
  const estado = cuentas.some((c) => vencida(c.fechaVencimiento)) ? ['Vencido', 'danger']
    : cuentas.some((c) => c.cobrado > 0) ? ['Abonado', 'info'] : ['Pendiente', 'warning'];

  const iva = useMutation({
    mutationFn: (id) => api.post(`/cuotas/${id}/iva`).then((r) => r.data),
    onSuccess: (d) => { toast(d.mensaje); qc.invalidateQueries({ queryKey: ['cobranza'] }); qc.invalidateQueries({ queryKey: ['cuotas'] }); },
    onError: (e) => toast(mensajeError(e), 'error'),
  });

  return (
    <article className="tarjeta p-4 flex flex-col gap-3" aria-label={`Cobro de ${cliente.nombre}`}>
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-semibold truncate"><Link className="tg-enlace" to={`/clientes/${cliente.id}`}>{cliente.nombre}</Link></h3>
          <p className="text-sm text-tg-muted">
            {cuentas.length} {cuentas.length === 1 ? 'cuenta' : 'cuentas'}
            {unaMoneda && <> · <strong className="text-tg-ink">{dinero(total, cuentas[0].moneda)}</strong></>}
          </p>
        </div>
        <Badge tono={estado[1]}>{estado[0]}</Badge>
      </header>

      {unaMoneda
        ? <LienzoCobro cliente={cliente} cuentas={cuentas} mensaje={finanzas.mensaje} finanzas={finanzas} logo={img} lienzoRef={lienzo} />
        : <Aviso tono="info">Este cliente tiene cuentas en quetzales y en dólares: elige las cuentas de una sola moneda.</Aviso>}

      <ul className="text-sm divide-y divide-tg-line">
        {cuentas.map((c) => (
          <li key={c.id} className="flex items-center justify-between gap-2 py-1.5">
            <span className="min-w-0">
              N.º {c.id} · <strong>{dinero(c.saldo, c.moneda)}</strong>
              {c.masIva && <span className="text-tg-muted"> ({dinero(c.saldo - ivaDeSaldo(c.saldo, true), c.moneda)} + IVA {dinero(ivaDeSaldo(c.saldo, true), c.moneda)})</span>}
            </span>
            {!c.sinFactura && (
              <button type="button" role="checkbox" aria-checked={!!c.masIva} className="boton-secundario !py-1 !px-2 text-xs"
                disabled={!puede('cobrar') || iva.isPending}
                title={c.masIva ? `Lleva IVA: ${dinero(c.base, c.moneda)} + 12 %. Pulsa para quitarlo` : 'Agregar 12 % de IVA a esta cuenta'}
                onClick={() => iva.mutate(c.id)}>
                {c.masIva ? '✓ ' : ''}+ IVA 12 %
              </button>
            )}
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap gap-2 mt-auto">
        <button type="button" className="boton" disabled={!unaMoneda} onClick={() => acciones.copiarImagen(lienzo.current)}><Copy aria-hidden="true" /> Copiar imagen</button>
        <button type="button" className="boton-secundario" disabled={!unaMoneda} onClick={() => acciones.descargar(lienzo.current, cliente)}><Download aria-hidden="true" /> Descargar</button>
        <button type="button" className="boton-secundario" disabled={!unaMoneda} onClick={() => acciones.copiarTexto(cliente, cuentas, finanzas.deposito)}><MessageSquareText aria-hidden="true" /> Copiar texto</button>
        <button type="button" className="boton-secundario" onClick={onElegir}><ListChecks aria-hidden="true" /> Elegir cuentas</button>
        {puede('clientes') && (
          <Link className="boton-secundario" to={`/clientes/${cliente.id}`}><Palette aria-hidden="true" /> Personalizar</Link>
        )}
      </div>
    </article>
  );
}
