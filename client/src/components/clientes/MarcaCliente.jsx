// Marca del cliente para la imagen de cobro (logo, Instagram, colores,
// estilo) y contenido contratado al mes. Datos que vienen del TORO Backoffice.
// El logo se pide al API con la sesión (mismo origen): así el canvas de la
// imagen de cobro puede copiarlo sin quedar «contaminado».
import { useEffect, useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ImageUp, Pencil, Wand2 } from 'lucide-react';
import { api, mensajeError } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { Panel, Modal, Campo, ErrorAviso, Aviso, Datos } from '../ui/Basicos';
import { ESTILOS_COBRO, TIPOS_CONTENIDO } from '../../utils/finanzas';
import { coloresDeImagen, tinta } from '../cobro/colores';

const MAX_LOGO = 3 * 1024 * 1024;
const TIPOS_LOGO = ['image/png', 'image/jpeg', 'image/webp'];
// Colores por defecto de la imagen (los del Backoffice: vino, naranja, crema)
const POR_DEFECTO = { colorMarca1: '#500711', colorMarca2: '#c84d19', colorMarca3: '#f2d69d' };

/** URL local (blob:) del logo del cliente, o null. */
export function useLogoCliente(cliente) {
  const { data: blob } = useQuery({
    queryKey: ['cliente-logo', cliente?.id, cliente?.logo],
    // ?v= cambia con cada logo: el server permite cachear 5 min y, sin esto,
    // el navegador mostraría el logo anterior tras reemplazarlo.
    queryFn: () => api.get(`/clientes/${cliente.id}/logo`, {
      responseType: 'blob',
      params: { v: `${cliente.logo.length}-${cliente.logo.slice(-12)}` },
    }).then((r) => r.data),
    enabled: !!cliente?.logo,
    staleTime: 5 * 60 * 1000,
  });
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!blob || !cliente?.logo) { setUrl(null); return undefined; }
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob, cliente?.logo]);
  return url;
}

const iniciales = (nombre) => String(nombre || '').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();

export function LogoCliente({ cliente, url, tam = 56 }) {
  const estilo = { width: tam, height: tam };
  if (url) return <img src={url} alt={`Logo de ${cliente.nombre}`} className="rounded-xl object-contain bg-white border border-tg-line" style={estilo} />;
  return (
    <span className="rounded-xl border border-tg-line flex items-center justify-center font-semibold text-tg-muted" style={estilo} aria-hidden="true">
      {iniciales(cliente.nombre)}
    </span>
  );
}

function Muestra({ color, nombre }) {
  if (!color) return null;
  return (
    <span className="inline-flex items-center gap-1.5 mr-3">
      <span className="inline-block w-4 h-4 rounded border border-tg-line" style={{ background: color }} aria-hidden="true" />
      <span className="text-sm"><span className="sr-only">{nombre}: </span>{color}</span>
    </span>
  );
}

export default function MarcaCliente({ cliente }) {
  const { puede } = useAuth();
  const [editando, setEditando] = useState(false);
  const logoUrl = useLogoCliente(cliente);
  const contenido = Array.isArray(cliente.contenidoMensual) ? cliente.contenidoMensual : [];
  const personalizado = !!(cliente.estiloCobro || cliente.instagram || cliente.colorMarca1 || cliente.colorMarca2 || cliente.colorMarca3);

  return (
    <Panel
      titulo="Imagen de cobro y contenido"
      subtitulo="Marca del cliente para su imagen de cobro y las piezas contratadas al mes"
      className="mb-3"
      accion={puede('clientes') && (
        <button type="button" className="boton-secundario" onClick={() => setEditando(true)}><Pencil aria-hidden="true" /> Editar</button>
      )}
    >
      <div className="flex items-start gap-4">
        <LogoCliente cliente={cliente} url={logoUrl} />
        <div className="flex-1 min-w-0">
          <Datos items={[
            { etiqueta: 'Estilo', valor: cliente.estiloCobro ? ESTILOS_COBRO[cliente.estiloCobro] : 'Sin personalizar', sub: personalizado ? undefined : 'Cabecera con la marca TORO' },
            { etiqueta: 'Instagram', valor: cliente.instagram ? `@${cliente.instagram}` : null },
            { etiqueta: 'Colores', valor: (cliente.colorMarca1 || cliente.colorMarca2 || cliente.colorMarca3) ? (
              <span className="flex flex-wrap">
                <Muestra color={cliente.colorMarca1} nombre="Fondo" />
                <Muestra color={cliente.colorMarca2} nombre="Acento" />
                <Muestra color={cliente.colorMarca3} nombre="Tarjeta" />
              </span>
            ) : null },
            { etiqueta: 'Contenido al mes', valor: contenido.length ? contenido.map((c) => `${c.cantidad} ${c.tipo}`).join(' · ') : null },
          ]} />
        </div>
      </div>
      {editando && <ModalMarca cliente={cliente} logoUrl={logoUrl} onCerrar={() => setEditando(false)} />}
    </Panel>
  );
}

function ModalMarca({ cliente, logoUrl, onCerrar }) {
  const qc = useQueryClient();
  const archivo = useRef(null);
  const [error, setError] = useState(null);
  const [aviso, setAviso] = useState(null);
  const inicialContenido = Array.isArray(cliente.contenidoMensual) ? cliente.contenidoMensual : [];
  const libreInicial = inicialContenido.find((c) => !TIPOS_CONTENIDO.includes(c.tipo));
  const [f, setF] = useState({
    instagram: cliente.instagram || '',
    estiloCobro: cliente.estiloCobro || '',
    colorMarca1: cliente.colorMarca1 || '',
    colorMarca2: cliente.colorMarca2 || '',
    colorMarca3: cliente.colorMarca3 || '',
    cantidades: Object.fromEntries(TIPOS_CONTENIDO.map((t) => [t, inicialContenido.find((c) => c.tipo === t)?.cantidad ?? ''])),
    libreTipo: libreInicial?.tipo || '',
    libreCantidad: libreInicial?.cantidad ?? '',
  });

  const recargar = () => {
    qc.invalidateQueries({ queryKey: ['cliente', String(cliente.id)] });
    qc.invalidateQueries({ queryKey: ['clientes'] });
  };

  const guardar = useMutation({
    mutationFn: () => {
      const contenidoMensual = TIPOS_CONTENIDO
        .map((tipo) => ({ tipo, cantidad: Number(f.cantidades[tipo] || 0) }))
        .filter((c) => c.cantidad > 0);
      if (f.libreTipo.trim() && Number(f.libreCantidad) > 0) contenidoMensual.push({ tipo: f.libreTipo.trim(), cantidad: Number(f.libreCantidad) });
      // Solo los campos de marca: el PUT deja intacto lo que no viaja.
      return api.put(`/clientes/${cliente.id}`, {
        instagram: f.instagram,
        estiloCobro: f.estiloCobro || null,
        colorMarca1: f.colorMarca1 || null,
        colorMarca2: f.colorMarca2 || null,
        colorMarca3: f.colorMarca3 || null,
        contenidoMensual,
      });
    },
    onSuccess: () => { recargar(); onCerrar(); },
    onError: (err) => setError(mensajeError(err)),
  });

  const subirLogo = useMutation({
    mutationFn: (file) => {
      const datos = new FormData();
      datos.append('logo', file);
      return api.post(`/clientes/${cliente.id}/logo`, datos);
    },
    onSuccess: () => { recargar(); setAviso('Logo actualizado.'); setError(null); },
    onError: (err) => setError(mensajeError(err)),
  });
  const quitarLogo = useMutation({
    mutationFn: () => api.delete(`/clientes/${cliente.id}/logo`),
    onSuccess: () => { recargar(); setAviso('Logo quitado.'); setError(null); },
    onError: (err) => setError(mensajeError(err)),
  });

  const elegirArchivo = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!TIPOS_LOGO.includes(file.type)) return setError('Formato no permitido: usa PNG, JPG o WebP');
    if (file.size > MAX_LOGO) return setError('El logo supera el límite de 3 MB');
    setAviso(null);
    subirLogo.mutate(file);
  };

  const sugerirColores = () => {
    if (!logoUrl) return;
    const img = new Image();
    img.onload = () => {
      const r = coloresDeImagen(img);
      if (!r) { setError('No pude leer colores del logo'); return; }
      setF((x) => ({ ...x, colorMarca1: r.c1, colorMarca2: r.c2, colorMarca3: r.c3 }));
      setError(null); setAviso('Colores tomados del logo. Revísalos y guarda.');
    };
    img.onerror = () => setError('No pude leer colores del logo');
    img.src = logoUrl;
  };

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const fondo = f.colorMarca1 || POR_DEFECTO.colorMarca1;
  const acento = f.colorMarca2 || POR_DEFECTO.colorMarca2;
  const tarjeta = f.colorMarca3 || POR_DEFECTO.colorMarca3;

  return (
    <Modal abierto titulo="Imagen de cobro y contenido" onCerrar={onCerrar} ancho="max-w-2xl">
      <form onSubmit={(e) => { e.preventDefault(); guardar.mutate(); }} className="space-y-4">
        <ErrorAviso error={error} />
        {aviso && <Aviso tono="success">{aviso}</Aviso>}

        <fieldset className="tg-hundida p-3">
          <legend className="sr-only">Logo</legend>
          <div className="flex items-center gap-4 flex-wrap">
            <LogoCliente cliente={cliente} url={logoUrl} tam={64} />
            <div className="flex flex-wrap gap-2">
              <input ref={archivo} type="file" accept={TIPOS_LOGO.join(',')} className="sr-only" onChange={elegirArchivo} aria-label="Elegir logo" />
              <button type="button" className="boton-secundario" onClick={() => archivo.current?.click()} disabled={subirLogo.isPending}>
                <ImageUp aria-hidden="true" /> {cliente.logo ? 'Cambiar logo' : 'Subir logo'}
              </button>
              {cliente.logo && <button type="button" className="tg-boton-texto" onClick={() => quitarLogo.mutate()} disabled={quitarLogo.isPending}>Quitar logo</button>}
            </div>
            <p className="text-xs text-tg-muted basis-full">PNG, JPG o WebP de hasta 3 MB.</p>
          </div>
        </fieldset>

        <div className="grid sm:grid-cols-2 gap-3">
          <Campo etiqueta="Instagram">
            <input className="campo" maxLength={60} placeholder="@marca" value={f.instagram} onChange={set('instagram')} />
          </Campo>
          <Campo etiqueta="Estilo de la imagen">
            <select className="campo" value={f.estiloCobro} onChange={set('estiloCobro')}>
              <option value="">Sin personalizar (marca TORO)</option>
              {Object.entries(ESTILOS_COBRO).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
            </select>
          </Campo>
        </div>

        <fieldset className="space-y-2">
          <legend className="etiqueta">Colores de la marca</legend>
          <div className="grid grid-cols-1 min-[480px]:grid-cols-3 gap-3">
            {[['colorMarca1', 'Fondo'], ['colorMarca2', 'Acento'], ['colorMarca3', 'Tarjeta']].map(([k, nombre]) => (
              <div key={k} className="flex items-center gap-2">
                <input type="color" aria-label={`Color ${nombre.toLowerCase()} (selector)`} className="w-11 h-11 rounded-lg border border-tg-line bg-transparent cursor-pointer shrink-0"
                  value={f[k] || POR_DEFECTO[k]} onChange={set(k)} />
                <label className="flex-1 min-w-0">
                  <span className="text-xs text-tg-muted block">{nombre}</span>
                  <input className="campo" placeholder={POR_DEFECTO[k]} maxLength={7} value={f[k]} onChange={set(k)} aria-label={`Color ${nombre.toLowerCase()} en hexadecimal`} />
                </label>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <button type="button" className="boton-secundario" onClick={sugerirColores} disabled={!logoUrl} title={logoUrl ? undefined : 'Sube un logo primero'}>
              <Wand2 aria-hidden="true" /> Sugerir desde el logo
            </button>
            {/* Vista rápida: tinta elegida por contraste, como en la imagen */}
            <span className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold" style={{ background: fondo, color: tinta(fondo, tarjeta) }}>
              Monto a pagar
              <span className="rounded px-2 py-0.5" style={{ background: tarjeta, color: tinta(tarjeta, fondo) }}>Q0.00</span>
              <span className="inline-block w-3 h-3 rounded-full" style={{ background: acento }} aria-hidden="true" />
            </span>
          </div>
          <p className="text-xs text-tg-muted">Vacío = colores de TORO (vino, naranja y crema).</p>
        </fieldset>

        <fieldset>
          <legend className="etiqueta">Contenido contratado al mes</legend>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {TIPOS_CONTENIDO.map((t) => (
              <Campo key={t} etiqueta={t}>
                <input type="number" min="0" max="999" step="1" inputMode="numeric" className="campo" value={f.cantidades[t]}
                  onChange={(e) => setF({ ...f, cantidades: { ...f.cantidades, [t]: e.target.value } })} />
              </Campo>
            ))}
            <div className="col-span-2">
              <Campo etiqueta="Otro (tipo)">
                <input className="campo" maxLength={40} placeholder="Ej. Blog" value={f.libreTipo} onChange={set('libreTipo')} />
              </Campo>
            </div>
            <Campo etiqueta="Cantidad">
              <input type="number" min="0" max="999" step="1" inputMode="numeric" className="campo" value={f.libreCantidad} onChange={set('libreCantidad')} />
            </Campo>
          </div>
        </fieldset>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="boton-secundario" onClick={onCerrar}>Cancelar</button>
          <button className="boton" disabled={guardar.isPending}>Guardar</button>
        </div>
      </form>
    </Modal>
  );
}
