import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { useEmpresa } from '../context/EmpresaContext';
import { usePlantillaLogo } from '../hooks/usePlantillaLogo';
import { Trash2, Upload } from 'lucide-react';
import { Titulo, Campo, Cargando, ErrorAviso, Volver, Panel, Interruptor } from '../components/ui/Basicos';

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
      <Volver to="/plantillas">Plantillas</Volver>
      <Titulo
        descripcion="Los cambios se ven en la vista previa; se aplican al guardar."
        accion={(
          <>
            <button className="boton-secundario" onClick={() => navigate('/plantillas')}>Cancelar</button>
            <button className="boton" onClick={() => guardar.mutate(form)} disabled={guardar.isPending}>Guardar</button>
          </>
        )}
      >
        {form.nombre || 'Plantilla'}
      </Titulo>

      <div className="grid lg:grid-cols-2 gap-6 items-start">
        {/* Formulario */}
        <div className="space-y-3">
          <ErrorAviso error={error} />
          <Panel titulo="General"><div className="space-y-3">
            <Campo etiqueta="Nombre de la plantilla">
              <input className="campo" value={form.nombre} onChange={set('nombre')} />
            </Campo>
            <Campo etiqueta="Empresa emisora">
              <select className="campo" value={form.empresaEmisoraId} onChange={set('empresaEmisoraId')}>
                <option value="">— Sin empresa —</option>
                {empresas.map((em) => <option key={em.id} value={em.id}>{em.nombre}</option>)}
              </select>
            </Campo>
            <Interruptor
              activo={!!form.porDefecto}
              etiquetas={['Plantilla predeterminada', 'No es la predeterminada']}
              onCambiar={(porDefecto) => setForm({ ...form, porDefecto })}
            />
          </div></Panel>

          <Panel titulo="Gradientes" subtitulo="Cada color es un gradiente (inicio y fin) para encabezados, tabla, total y pie del PDF.">
            <div className="space-y-3">
            <GradientPicker etiqueta="Primario (header, tabla, footer)" desde={form.colorPrimario} hasta={form.colorPrimario2} onDesde={set('colorPrimario')} onHasta={set('colorPrimario2')} />
            <GradientPicker etiqueta="Acento (total)" desde={form.colorAcento} hasta={form.colorAcento2} onDesde={set('colorAcento')} onHasta={set('colorAcento2')} />
            <GradientPicker etiqueta="Secundario (no incluye)" desde={form.colorSecundario} hasta={form.colorSecundario2} onDesde={set('colorSecundario')} onHasta={set('colorSecundario2')} />
            </div>
          </Panel>

          <Panel titulo="Logo">
            <ErrorAviso error={errorLogo} />
            <div className="flex items-center gap-3">
              {/* El logo se ve sobre blanco, como en el PDF */}
              <div className="w-20 h-20 rounded-xl border border-tg-line grid place-items-center overflow-hidden bg-white">
                {logo ? <img src={logo} alt="Logo" className="max-w-full max-h-full object-contain" /> : <span className="text-xs text-[#5c5552]">Sin logo</span>}
              </div>
              <div className="flex flex-col items-start gap-1">
                <label className="boton-secundario cursor-pointer">
                  <Upload aria-hidden="true" /> {subirLogo.isPending ? 'Subiendo…' : 'Subir logo'}
                  <input type="file" accept="image/png,image/jpeg,image/svg+xml" className="hidden" onChange={elegirLogo} />
                </label>
                {tieneLogo && <button className="tg-boton-texto chico" data-tono="danger" onClick={() => quitarLogo.mutate()}><Trash2 className="w-3.5 h-3.5" aria-hidden="true" /> Quitar logo</button>}
              </div>
            </div>
          </Panel>

          <Panel titulo="Términos y condiciones">
            <textarea className="campo min-h-[120px]" aria-label="Términos y condiciones" value={form.textoTerminos || ''} onChange={set('textoTerminos')} placeholder="Validez de la oferta, condiciones de pago, etc." />
          </Panel>

          <Panel titulo="Datos bancarios">
            <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
              <Campo etiqueta="Banco"><input className="campo" value={form.bancoNombre || ''} onChange={set('bancoNombre')} /></Campo>
              <Campo etiqueta="Moneda"><input className="campo" value={form.bancoMoneda || ''} onChange={set('bancoMoneda')} placeholder="GTQ / USD" /></Campo>
              <Campo etiqueta="Nombre de la cuenta"><input className="campo" value={form.bancoCuentaNombre || ''} onChange={set('bancoCuentaNombre')} /></Campo>
              <Campo etiqueta="Número de cuenta"><input className="campo" value={form.bancoCuentaNumero || ''} onChange={set('bancoCuentaNumero')} /></Campo>
            </div>
          </Panel>

          <Panel titulo="Datos de contacto">
            <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
              <Campo etiqueta="Teléfono"><input className="campo" value={form.contactoTelefono || ''} onChange={set('contactoTelefono')} /></Campo>
              <Campo etiqueta="Email"><input className="campo" value={form.contactoEmail || ''} onChange={set('contactoEmail')} /></Campo>
              <Campo etiqueta="Sitio web"><input className="campo" value={form.contactoWeb || ''} onChange={set('contactoWeb')} /></Campo>
            </div>
          </Panel>
        </div>

        {/* Vista previa en vivo */}
        <div className="lg:sticky lg:top-4">
          <div className="tg-rotulo mb-2">Vista previa (datos de ejemplo)</div>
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
        <input type="color" value={desde} onChange={onDesde} className="w-10 h-10 rounded-xl border border-tg-rim bg-transparent cursor-pointer shrink-0" title="Inicio" aria-label={`${etiqueta}: color inicial`} />
        <input type="color" value={hasta} onChange={onHasta} className="w-10 h-10 rounded-xl border border-tg-rim bg-transparent cursor-pointer shrink-0" title="Fin" aria-label={`${etiqueta}: color final`} />
        <span className="flex-1 h-10 rounded-xl border border-tg-line" aria-hidden="true" style={{ backgroundImage: `linear-gradient(135deg, ${desde}, ${hasta})` }} />
      </div>
    </div>
  );
}

// Maqueta HTML que refleja el PDF final con gradientes (la generación real está en el backend).
// Es "papel": colores fijos en hex, no tokens del tema (el PDF siempre es claro).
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
    <div className="rounded-2xl overflow-hidden border border-tg-line bg-white text-[#1f1a18] shadow-tarjeta text-[11px]">
      {/* Header con gradiente primario */}
      <div className="flex items-center justify-between px-5 py-4" style={{ backgroundImage: gradPrimario }}>
        <div className="flex items-center gap-2">
          {logo ? <img src={logo} alt="logo" className="h-8 max-w-[120px] object-contain" />
            : <span className="font-bold text-lg text-white">Toro</span>}
        </div>
        <div className="text-right text-white">
          <div className="font-bold tracking-[0.2em]">COTIZACIÓN</div>
          <div className="text-[10px] opacity-90">COT-2026-001 · {new Date().toLocaleDateString('es-GT', { day: '2-digit', month: 'long', year: 'numeric' })}</div>
        </div>
      </div>

      <div className="p-5 space-y-4">
        <div>
          <div className="text-[#5c5552] uppercase tracking-wider text-[9px]">Cliente</div>
          <div className="font-semibold">Banco Azul, S.A.</div>
          <div className="text-[#5c5552]">Proyecto: Campaña de marca 2026</div>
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
              <tr key={i} className="border-b border-[#ece7e2] align-top">
                <td className="px-2 py-2">
                  <div className="font-semibold">{l.titulo}</div>
                  <div className="text-[#5c5552]">{l.desc}</div>
                </td>
                <td className="px-2 py-2 text-right whitespace-nowrap font-semibold">{l.precio}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Incluye / No incluye con chips de gradiente (muestra de ejemplo) */}
        <div className="flex gap-2"><Chip grad={gradAcento} tipo="check" /><div><span className="font-semibold uppercase tracking-wider text-[9px]">Incluye</span><p className="text-[#5c5552]">Plan editorial, piezas de video y reportería mensual.</p></div></div>
        <div className="flex gap-2"><Chip grad={gradSecundario} tipo="x" /><div><span className="font-semibold uppercase tracking-wider text-[9px]">No incluye</span><p className="text-[#5c5552]">Pauta publicitaria y fotografía en locación externa.</p></div></div>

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
            <p className="text-[#4a4441] whitespace-pre-wrap leading-snug">{form.textoTerminos}</p>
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
