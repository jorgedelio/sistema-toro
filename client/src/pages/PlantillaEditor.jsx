import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { useEmpresa } from '../context/EmpresaContext';
import { usePlantillaLogo } from '../hooks/usePlantillaLogo';
import { Titulo, Campo, Cargando, ErrorAviso } from '../components/ui/Basicos';

const MAX = 5 * 1024 * 1024;
const TIPOS_OK = ['image/png', 'image/jpeg', 'image/svg+xml'];

export default function PlantillaEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { empresas } = useEmpresa();
  const [form, setForm] = useState(null);
  const [error, setError] = useState(null);
  const [errorLogo, setErrorLogo] = useState(null);
  const [logoVersion, setLogoVersion] = useState(0);
  const [tieneLogo, setTieneLogo] = useState(false);

  const { data: plantilla, isLoading } = useQuery({
    queryKey: ['plantilla', id],
    queryFn: () => api.get(`/plantillas/${id}`).then((r) => r.data),
  });

  useEffect(() => {
    if (plantilla && !form) {
      const { empresaEmisora, cotizaciones, creadaEn, logoUrl, ...resto } = plantilla;
      setForm({ ...resto, empresaEmisoraId: plantilla.empresaEmisoraId || '' });
      setTieneLogo(!!plantilla.logoUrl);
    }
  }, [plantilla, form]);

  const logo = usePlantillaLogo(id, tieneLogo, logoVersion);

  const guardar = useMutation({
    mutationFn: (datos) => api.put(`/plantillas/${id}`, datos),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['plantillas'] });
      qc.invalidateQueries({ queryKey: ['plantilla', id] });
      navigate('/plantillas');
    },
    onError: (err) => setError(mensajeError(err)),
  });

  const subirLogo = useMutation({
    mutationFn: (file) => {
      const fd = new FormData();
      fd.append('logo', file);
      return api.post(`/plantillas/${id}/logo`, fd);
    },
    onSuccess: () => { setTieneLogo(true); setLogoVersion((v) => v + 1); setErrorLogo(null); },
    onError: (err) => setErrorLogo(mensajeError(err)),
  });
  const quitarLogo = useMutation({
    mutationFn: () => api.delete(`/plantillas/${id}/logo`),
    onSuccess: () => { setTieneLogo(false); setLogoVersion((v) => v + 1); },
  });

  const elegirLogo = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorLogo(null);
    if (!TIPOS_OK.includes(file.type)) return setErrorLogo('Usa PNG, JPG o SVG');
    if (file.size > MAX) return setErrorLogo('La imagen supera el límite de 5 MB');
    subirLogo.mutate(file);
  };

  if (isLoading || !form) return <Cargando />;

  const set = (campo) => (e) => setForm({ ...form, [campo]: e.target.value });
  const empresaNombre = empresas.find((em) => em.id === Number(form.empresaEmisoraId))?.nombre;

  return (
    <div>
      <Link to="/plantillas" className="text-sm text-[color:var(--accent-from)] hover:underline">← Plantillas</Link>
      <Titulo accion={(
        <div className="flex gap-2">
          <button className="boton-secundario" onClick={() => navigate('/plantillas')}>Cancelar</button>
          <button className="boton" onClick={() => guardar.mutate(form)} disabled={guardar.isPending}>Guardar</button>
        </div>
      )}>
        {form.nombre || 'Plantilla'}
      </Titulo>

      <div className="grid lg:grid-cols-2 gap-6 items-start">
        {/* Formulario */}
        <div className="space-y-4">
          <ErrorAviso error={error} />
          <div className="tarjeta space-y-3">
            <Campo etiqueta="Nombre de la plantilla">
              <input className="campo" value={form.nombre} onChange={set('nombre')} />
            </Campo>
            <Campo etiqueta="Empresa emisora">
              <select className="campo" value={form.empresaEmisoraId} onChange={set('empresaEmisoraId')}>
                <option value="">— Sin empresa —</option>
                {empresas.map((em) => <option key={em.id} value={em.id}>{em.nombre}</option>)}
              </select>
            </Campo>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={!!form.porDefecto} onChange={(e) => setForm({ ...form, porDefecto: e.target.checked })} />
              Usar como plantilla predeterminada
            </label>
          </div>

          <div className="tarjeta space-y-3">
            <h2 className="!text-lg">Gradientes</h2>
            <p className="text-xs text-neutral-500 -mt-1">Cada color es un gradiente (inicio → fin) que se usa en headers, tabla, total y footer del PDF.</p>
            <GradientPicker etiqueta="Primario (header, tabla, footer)" desde={form.colorPrimario} hasta={form.colorPrimario2} onDesde={set('colorPrimario')} onHasta={set('colorPrimario2')} />
            <GradientPicker etiqueta="Acento (total)" desde={form.colorAcento} hasta={form.colorAcento2} onDesde={set('colorAcento')} onHasta={set('colorAcento2')} />
            <GradientPicker etiqueta="Secundario (no incluye)" desde={form.colorSecundario} hasta={form.colorSecundario2} onDesde={set('colorSecundario')} onHasta={set('colorSecundario2')} />
          </div>

          <div className="tarjeta space-y-3">
            <h2 className="!text-lg">Logo</h2>
            <ErrorAviso error={errorLogo} />
            <div className="flex items-center gap-3">
              <div className="w-20 h-20 rounded-xl border border-neutral-200 dark:border-neutral-700 grid place-items-center overflow-hidden bg-neutral-50 dark:bg-neutral-950">
                {logo ? <img src={logo} alt="Logo" className="max-w-full max-h-full object-contain" /> : <span className="text-xs text-neutral-400">Sin logo</span>}
              </div>
              <div className="flex flex-col gap-2">
                <label className="boton-secundario !py-1.5 text-sm cursor-pointer inline-block">
                  {subirLogo.isPending ? 'Subiendo…' : 'Subir logo…'}
                  <input type="file" accept="image/png,image/jpeg,image/svg+xml" className="hidden" onChange={elegirLogo} />
                </label>
                {tieneLogo && <button className="text-xs text-red-500 hover:underline text-left" onClick={() => quitarLogo.mutate()}>Quitar logo</button>}
              </div>
            </div>
          </div>

          <div className="tarjeta space-y-3">
            <h2 className="!text-lg">Términos y condiciones</h2>
            <textarea className="campo min-h-[120px]" value={form.textoTerminos || ''} onChange={set('textoTerminos')} placeholder="Validez de la oferta, condiciones de pago, etc." />
          </div>

          <div className="tarjeta space-y-3">
            <h2 className="!text-lg">Datos bancarios</h2>
            <div className="grid grid-cols-2 gap-3">
              <Campo etiqueta="Banco"><input className="campo" value={form.bancoNombre || ''} onChange={set('bancoNombre')} /></Campo>
              <Campo etiqueta="Moneda"><input className="campo" value={form.bancoMoneda || ''} onChange={set('bancoMoneda')} placeholder="GTQ / USD" /></Campo>
              <Campo etiqueta="Nombre de la cuenta"><input className="campo" value={form.bancoCuentaNombre || ''} onChange={set('bancoCuentaNombre')} /></Campo>
              <Campo etiqueta="Número de cuenta"><input className="campo" value={form.bancoCuentaNumero || ''} onChange={set('bancoCuentaNumero')} /></Campo>
            </div>
          </div>

          <div className="tarjeta space-y-3">
            <h2 className="!text-lg">Datos de contacto</h2>
            <div className="grid grid-cols-2 gap-3">
              <Campo etiqueta="Teléfono"><input className="campo" value={form.contactoTelefono || ''} onChange={set('contactoTelefono')} /></Campo>
              <Campo etiqueta="Email"><input className="campo" value={form.contactoEmail || ''} onChange={set('contactoEmail')} /></Campo>
              <Campo etiqueta="Sitio web"><input className="campo" value={form.contactoWeb || ''} onChange={set('contactoWeb')} /></Campo>
            </div>
          </div>
        </div>

        {/* Vista previa en vivo */}
        <div className="lg:sticky lg:top-20">
          <div className="text-xs text-neutral-500 mb-2">Vista previa (datos de ejemplo)</div>
          <PreviewPlantilla form={form} logo={logo} empresaNombre={empresaNombre} />
        </div>
      </div>
    </div>
  );
}

// Selector de gradiente: color inicial + final, con barra de vista previa
function GradientPicker({ etiqueta, desde, hasta, onDesde, onHasta }) {
  return (
    <div>
      <label className="etiqueta">{etiqueta}</label>
      <div className="flex items-center gap-2">
        <input type="color" value={desde} onChange={onDesde} className="w-9 h-9 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-transparent cursor-pointer shrink-0" title="Inicio" />
        <input type="color" value={hasta} onChange={onHasta} className="w-9 h-9 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-transparent cursor-pointer shrink-0" title="Fin" />
        <span className="flex-1 h-9 rounded-lg border border-neutral-200 dark:border-neutral-700" style={{ backgroundImage: `linear-gradient(135deg, ${desde}, ${hasta})` }} />
      </div>
    </div>
  );
}

// Maqueta HTML que refleja el PDF final con gradientes (la generación real está en el backend)
function PreviewPlantilla({ form, logo, empresaNombre }) {
  const g = (c1, c2) => `linear-gradient(135deg, ${c1}, ${c2})`;
  const gradPrimario = g(form.colorPrimario, form.colorPrimario2);
  const gradAcento = g(form.colorAcento, form.colorAcento2);
  const gradSecundario = g(form.colorSecundario, form.colorSecundario2);
  const lineas = [
    { titulo: 'Estrategia de contenido', desc: 'Plan editorial mensual y calendario de publicaciones.', precio: 'Q6,000.00' },
    { titulo: 'Producción audiovisual', desc: '4 piezas de video cortas optimizadas para redes.', precio: 'Q5,200.00' },
  ];
  const Chip = ({ grad, tipo }) => (
    <span className="inline-grid place-items-center w-4 h-4 rounded-[5px] text-white text-[9px] shrink-0" style={{ backgroundImage: grad }}>{tipo === 'check' ? '✓' : '✕'}</span>
  );
  return (
    <div className="rounded-2xl overflow-hidden border border-neutral-200 dark:border-neutral-700 bg-white text-neutral-900 shadow-tarjeta text-[11px]">
      {/* Header con gradiente primario */}
      <div className="flex items-center justify-between px-5 py-4" style={{ backgroundImage: gradPrimario }}>
        <div className="flex items-center gap-2">
          {logo ? <img src={logo} alt="logo" className="h-8 max-w-[120px] object-contain" />
            : <span className="font-bold text-lg text-white">delio.</span>}
        </div>
        <div className="text-right text-white">
          <div className="font-bold tracking-[0.2em]">COTIZACIÓN</div>
          <div className="text-[10px] opacity-90">COT-2026-001 · {new Date().toLocaleDateString('es-GT', { day: '2-digit', month: 'long', year: 'numeric' })}</div>
        </div>
      </div>

      <div className="p-5 space-y-4">
        <div>
          <div className="text-neutral-400 uppercase tracking-wider text-[9px]">Cliente</div>
          <div className="font-semibold">Banco Azul, S.A.</div>
          <div className="text-neutral-500">Proyecto: Campaña de marca 2026</div>
        </div>

        {/* Tabla de servicios con cabecera en gradiente */}
        <table className="w-full border-collapse rounded-lg overflow-hidden">
          <thead>
            <tr className="text-white text-left" style={{ backgroundImage: gradPrimario }}>
              <th className="px-2 py-1.5 font-semibold uppercase tracking-wider text-[9px]">Servicio</th>
              <th className="px-2 py-1.5 font-semibold uppercase tracking-wider text-[9px] text-right">Precio</th>
            </tr>
          </thead>
          <tbody>
            {lineas.map((l, i) => (
              <tr key={i} className="border-b border-neutral-100 align-top">
                <td className="px-2 py-2">
                  <div className="font-semibold">{l.titulo}</div>
                  <div className="text-neutral-500">{l.desc}</div>
                </td>
                <td className="px-2 py-2 text-right whitespace-nowrap font-semibold">{l.precio}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Incluye / No incluye con chips de gradiente (muestra de ejemplo) */}
        <div className="flex gap-2"><Chip grad={gradAcento} tipo="check" /><div><span className="font-semibold uppercase tracking-wider text-[9px]">Incluye</span><p className="text-neutral-500">Plan editorial, piezas de video y reportería mensual.</p></div></div>
        <div className="flex gap-2"><Chip grad={gradSecundario} tipo="x" /><div><span className="font-semibold uppercase tracking-wider text-[9px]">No incluye</span><p className="text-neutral-500">Pauta publicitaria y fotografía en locación externa.</p></div></div>

        {/* Total con gradiente de acento */}
        <div className="flex justify-end">
          <div className="px-4 py-2 rounded-xl text-white font-bold shadow-suave" style={{ backgroundImage: gradAcento }}>
            TOTAL: Q11,200.00
          </div>
        </div>

        {/* Términos */}
        {form.textoTerminos && (
          <div>
            <div className="font-semibold uppercase tracking-wider text-[9px] mb-1" style={{ color: form.colorPrimario }}>Términos y condiciones</div>
            <p className="text-neutral-600 whitespace-pre-wrap leading-snug">{form.textoTerminos}</p>
          </div>
        )}
      </div>

      {/* Footer con gradiente primario */}
      <div className="px-5 py-3 text-white grid grid-cols-2 gap-3 text-[10px]" style={{ backgroundImage: gradPrimario }}>
        <div>
          <div className="font-semibold uppercase tracking-wider mb-0.5">Datos bancarios</div>
          {form.bancoNombre && <div>{form.bancoNombre}{form.bancoMoneda ? ` · ${form.bancoMoneda}` : ''}</div>}
          {form.bancoCuentaNombre && <div>{form.bancoCuentaNombre}</div>}
          {form.bancoCuentaNumero && <div>Cuenta: {form.bancoCuentaNumero}</div>}
        </div>
        <div className="text-right">
          <div className="font-semibold uppercase tracking-wider mb-0.5">{empresaNombre || 'Contacto'}</div>
          {form.contactoTelefono && <div>{form.contactoTelefono}</div>}
          {form.contactoEmail && <div>{form.contactoEmail}</div>}
          {form.contactoWeb && <div>{form.contactoWeb}</div>}
        </div>
      </div>
    </div>
  );
}
