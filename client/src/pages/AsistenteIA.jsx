import { useState, useRef, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useEmpresa } from '../context/EmpresaContext';
import { dinero } from '../utils/formato';
import { ArrowRight, BarChart3, FilePen, RefreshCw, Send, Sparkles } from 'lucide-react';
import { Titulo, Cargando, ErrorAviso, Badge, Aviso, Panel, Segmentado } from '../components/ui/Basicos';

export default function AsistenteIA() {
  const [vista, setVista] = useState('cotizador');
  const { data: estado } = useQuery({
    queryKey: ['ia-estado'],
    queryFn: () => api.get('/ia/estado').then((r) => r.data),
  });

  return (
    <div>
      <Titulo descripcion="Borradores de cotización, preguntas sobre tus números y clientes a reactivar.">Asistente IA</Titulo>
      {estado && !estado.disponible && (
        <Aviso tono="warning" className="mb-4">
          Para activar los agentes de IA agrega tu <code className="font-mono">ANTHROPIC_API_KEY</code> en <code className="font-mono">server/.env</code> y reinicia el servidor. El resto del sistema funciona normalmente.
        </Aviso>
      )}
      <div className="mb-5">
        <Segmentado
          etiqueta="Agente"
          valor={vista}
          onCambiar={setVista}
          opciones={[
            { valor: 'cotizador', etiqueta: <><FilePen aria-hidden="true" /> Cotizaciones</> },
            { valor: 'bi', etiqueta: <><BarChart3 aria-hidden="true" /> BI conversacional</> },
            { valor: 'prospeccion', etiqueta: <><RefreshCw aria-hidden="true" /> Prospección</> },
          ]}
        />
      </div>
      {vista === 'cotizador' && <Cotizador />}
      {vista === 'bi' && <BI />}
      {vista === 'prospeccion' && <Prospeccion />}
    </div>
  );
}

function Cotizador() {
  const navigate = useNavigate();
  const { empresaActual } = useEmpresa();
  const { puedeEditar } = useAuth();
  const [brief, setBrief] = useState('');
  const [borrador, setBorrador] = useState(null);
  const [error, setError] = useState(null);

  const generar = useMutation({
    mutationFn: () => api.post('/ia/cotizacion', { brief, empresaNombre: empresaActual?.nombre }).then((r) => r.data),
    onSuccess: (data) => { setBorrador(data); setError(null); },
    onError: (err) => setError(mensajeError(err)),
  });

  return (
    <div className="max-w-3xl space-y-3">
      <Panel titulo="Describe el trabajo" subtitulo="La IA genera un borrador con líneas, precios e impuestos guatemaltecos calculados.">
      <label htmlFor="ia-brief" className="sr-only">Descripción del trabajo</label>
      <textarea
        id="ia-brief"
        className="campo mb-3"
        rows={4}
        placeholder="Ej: El cliente Banco Azul quiere un podcast corporativo de 8 episodios con video, lanzamiento en septiembre, presupuesto alrededor de Q60,000…"
        value={brief}
        onChange={(e) => setBrief(e.target.value)}
      />
      <button className="boton" onClick={() => generar.mutate()} disabled={generar.isPending || !brief.trim()}>
        <Sparkles aria-hidden="true" /> {generar.isPending ? 'Generando borrador…' : 'Generar borrador'}
      </button>
      </Panel>
      <ErrorAviso error={error} />

      {borrador && (
        <section className="tarjeta space-y-3" aria-live="polite">
          <header className="tg-panel-cabeza !mb-1">
            <h2>{borrador.titulo}</h2>
            <Badge tono={borrador.tipo === 'RECURRENTE' ? 'accent' : 'info'}>{borrador.tipo === 'RECURRENTE' ? 'Recurrente' : 'Proyecto'}</Badge>
          </header>
          <div className="tg-tabla !p-0">
            <table>
              <thead><tr>
                <th scope="col">Descripción</th><th scope="col" className="text-right">Cant.</th><th scope="col" className="text-right">Precio</th><th scope="col" className="text-right">Total</th>
              </tr></thead>
              <tbody>
                {borrador.lineas.map((l, i) => (
                  <tr key={i}>
                    <td className="px-4 py-2.5 min-w-[180px]">{l.descripcion}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{l.cantidad}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums whitespace-nowrap">{dinero(l.precioUnitario, borrador.moneda)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums whitespace-nowrap">{dinero(l.cantidad * l.precioUnitario, borrador.moneda)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <dl className="tg-hundida ml-auto w-full sm:w-72 p-3 text-sm space-y-1">
            <div className="flex justify-between text-tg-muted"><dt>Base</dt><dd className="tabular-nums">{dinero(borrador.impuestos.base, borrador.moneda)}</dd></div>
            <div className="flex justify-between text-tg-muted"><dt>IVA incluido</dt><dd className="tabular-nums">{dinero(borrador.impuestos.iva, borrador.moneda)}</dd></div>
            <div className="flex justify-between text-tg-muted"><dt>ISR estimado</dt><dd className="tabular-nums">{dinero(borrador.impuestos.isr, borrador.moneda)}</dd></div>
            <div className="flex justify-between font-bold pt-1 border-t border-tg-line"><dt>Total</dt><dd className="tabular-nums">{dinero(borrador.total, borrador.moneda)}</dd></div>
          </dl>
          {borrador.notas && <p className="text-sm text-tg-muted">{borrador.notas}</p>}
          {puedeEditar && (
            <div className="flex justify-end">
              <button
                className="boton"
                onClick={() => {
                  sessionStorage.setItem('borradorIA', JSON.stringify(borrador));
                  navigate('/cotizaciones/nueva?desdeIA=1');
                }}
              >
                Continuar en el editor de cotizaciones <ArrowRight aria-hidden="true" />
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function BI() {
  const [mensajes, setMensajes] = useState([]);
  const [pregunta, setPregunta] = useState('');
  const [error, setError] = useState(null);
  const finRef = useRef(null);

  // Cuerpo en bloque: en navegadores recientes scrollIntoView devuelve una promesa, y
  // un efecto que devuelve algo que no es función rompe el desmontaje (pantalla en blanco).
  useEffect(() => { finRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [mensajes]);

  const preguntar = useMutation({
    mutationFn: (p) => api.post('/ia/bi', {
      pregunta: p,
      historial: mensajes.map((m) => ({ role: m.rol === 'yo' ? 'user' : 'assistant', content: m.texto })),
    }).then((r) => r.data),
    onSuccess: (data) => { setMensajes((m) => [...m, { rol: 'ia', texto: data.respuesta }]); setError(null); },
    onError: (err) => setError(mensajeError(err)),
  });

  const enviar = (e) => {
    e.preventDefault();
    if (!pregunta.trim()) return;
    setMensajes((m) => [...m, { rol: 'yo', texto: pregunta }]);
    preguntar.mutate(pregunta);
    setPregunta('');
  };

  const SUGERENCIAS = [
    '¿Cuál es mi utilidad proyectada este año?',
    '¿Qué facturas están vencidas?',
    '¿Qué proyecto deja mejor margen?',
    '¿Cómo se ve el pipeline de ventas?',
  ];

  return (
    <div className="max-w-3xl flex flex-col" style={{ minHeight: '60vh' }}>
      <div className="flex-1 space-y-3 mb-4">
        {mensajes.length === 0 && (
          <div className="tarjeta text-sm text-tg-muted">
            Pregunta en lenguaje natural sobre los datos reales del sistema. Por ejemplo:
            <div className="flex flex-wrap gap-2 mt-3">
              {SUGERENCIAS.map((s) => (
                <button key={s} className="boton-secundario text-left !font-medium" onClick={() => { setMensajes((m) => [...m, { rol: 'yo', texto: s }]); preguntar.mutate(s); }}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {mensajes.map((m, i) => (
          <div key={i} className={`max-w-[85%] px-4 py-2.5 rounded-2xl text-sm whitespace-pre-wrap ${
            m.rol === 'yo' ? 'ml-auto bg-tg-primary text-tg-primary-ink rounded-br-md' : 'tg-hundida rounded-bl-md'
          }`}>
            <span className="sr-only">{m.rol === 'yo' ? 'Tú: ' : 'Asistente: '}</span>
            {m.texto}
          </div>
        ))}
        {preguntar.isPending && <div className="tg-hundida max-w-[85%] px-4 py-2.5 text-sm text-tg-muted" role="status">Consultando los datos…</div>}
        <ErrorAviso error={error} />
        <div ref={finRef} />
      </div>
      <form onSubmit={enviar} className="flex gap-2 sticky bottom-0">
        <input className="campo" aria-label="Pregunta" placeholder="Pregunta sobre tus números…" value={pregunta} onChange={(e) => setPregunta(e.target.value)} />
        <button className="boton" disabled={preguntar.isPending}><Send aria-hidden="true" /> Enviar</button>
      </form>
    </div>
  );
}

function Prospeccion() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['prospeccion'],
    queryFn: () => api.get('/ia/prospeccion').then((r) => r.data),
    staleTime: 5 * 60 * 1000,
  });

  if (isLoading) return <Cargando />;
  if (error) return <ErrorAviso error={mensajeError(error)} />;

  return (
    <div className="max-w-4xl space-y-3">
      {data.aviso && <Aviso tono="warning">{data.aviso}</Aviso>}
      {data.sugerencias && (
        <Panel titulo="Sugerencias de reactivación">
          <div className="text-sm whitespace-pre-wrap max-w-[75ch]">{data.sugerencias}</div>
        </Panel>
      )}
      <div className="grid lg:grid-cols-2 gap-3">
        <Panel
          titulo={`Clientes dormidos (${(data.clientesDormidos || data.dormidos || []).length})`}
          subtitulo="Activos sin proyecto vigente ni oportunidad en 90 días."
        >
          <ul className="divide-y divide-tg-line text-sm">
            {(data.clientesDormidos || data.dormidos || []).map((c, i) => (
              <li key={i} className="py-2.5 first:pt-0 last:pb-0">
                <span className="font-semibold">{c.nombre}</span> <span className="text-tg-muted">· {c.empresa?.nombre || c.empresa}</span>
                {c.ultimoProyecto && <div className="text-xs text-tg-muted mt-0.5">Último: {c.ultimoProyecto.nombre} ({c.ultimoProyecto.estado.charAt(0) + c.ultimoProyecto.estado.slice(1).toLowerCase()})</div>}
              </li>
            ))}
            {(data.clientesDormidos || data.dormidos || []).length === 0 && <li className="text-tg-muted">Ninguno: todos los clientes tienen actividad.</li>}
          </ul>
        </Panel>
        <Panel
          titulo={`Negocios perdidos a reactivar (${(data.negociosPerdidos || data.perdidas || []).length})`}
          subtitulo={'Marcados al mover tarjetas a "Cierre perdido".'}
        >
          <ul className="divide-y divide-tg-line text-sm">
            {(data.negociosPerdidos || data.perdidas || []).map((o, i) => (
              <li key={i} className="py-2.5 first:pt-0 last:pb-0">
                <span className="font-semibold">{o.nombre}</span> <span className="text-tg-muted">· {o.cliente?.nombre || o.cliente}</span>
                {o.valorEstimado !== undefined && <span className="text-tg-muted"> · {dinero(o.valorEstimado)}</span>}
                {o.valor !== undefined && <span className="text-tg-muted"> · {dinero(o.valor)}</span>}
                {(o.motivoPerdida || o.motivo) && <div className="text-xs text-tg-danger mt-0.5">Motivo: {o.motivoPerdida || o.motivo}</div>}
              </li>
            ))}
            {(data.negociosPerdidos || data.perdidas || []).length === 0 && <li className="text-tg-muted">Sin negocios en la lista de reactivación.</li>}
          </ul>
        </Panel>
      </div>
      <p className="text-sm text-tg-muted">
        Retoma un negocio creando una nueva oportunidad en <Link to="/pipeline" className="tg-enlace inline-flex items-center gap-1">Ventas <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" /></Link>
      </p>
    </div>
  );
}
