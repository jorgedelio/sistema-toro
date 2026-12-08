import { useState, useRef, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { api, mensajeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useEmpresa } from '../context/EmpresaContext';
import { dinero, fechaCorta } from '../utils/formato';
import { Titulo, Cargando, ErrorAviso, Badge } from '../components/ui/Basicos';

export default function AsistenteIA() {
  const [vista, setVista] = useState('cotizador');
  const { data: estado } = useQuery({
    queryKey: ['ia-estado'],
    queryFn: () => api.get('/ia/estado').then((r) => r.data),
  });

  return (
    <div>
      <Titulo>Asistente IA</Titulo>
      {estado && !estado.disponible && (
        <div className="mb-4 px-4 py-3 rounded-lg bg-yellow-100 text-yellow-800 dark:bg-yellow-900/40 dark:text-yellow-200 text-sm">
          Para activar los agentes de IA agrega tu <code className="font-mono">ANTHROPIC_API_KEY</code> en <code className="font-mono">server/.env</code> y reinicia el servidor. El resto del sistema funciona normalmente.
        </div>
      )}
      <div className="flex gap-2 mb-5">
        {[['cotizador', '✎ Asistente de cotizaciones'], ['bi', '◆ BI conversacional'], ['prospeccion', '↻ Prospección']].map(([v, nombre]) => (
          <button key={v} onClick={() => setVista(v)}
            className={`px-3 py-1.5 rounded-lg text-sm border transition ${vista === v ? 'bg-[image:var(--accent-grad)] text-white border-transparent shadow-suave' : 'border-neutral-300 dark:border-neutral-700 hover:border-[color:var(--accent-from)]'}`}>
            {nombre}
          </button>
        ))}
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
    <div className="max-w-3xl space-y-4">
      <p className="text-sm text-neutral-500">
        Describe el trabajo en lenguaje natural y la IA genera un borrador con líneas, precios e impuestos guatemaltecos calculados.
      </p>
      <textarea
        className="campo"
        rows={4}
        placeholder="Ej: El cliente Banco Azul quiere un podcast corporativo de 8 episodios con video, lanzamiento en septiembre, presupuesto alrededor de Q60,000…"
        value={brief}
        onChange={(e) => setBrief(e.target.value)}
      />
      <button className="boton" onClick={() => generar.mutate()} disabled={generar.isPending || !brief.trim()}>
        {generar.isPending ? 'Generando borrador…' : 'Generar borrador de cotización'}
      </button>
      <ErrorAviso error={error} />

      {borrador && (
        <div className="tarjeta space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-titulo text-xl">{borrador.titulo}</h3>
            <Badge clase={borrador.tipo === 'RECURRENTE' ? 'bg-toro-naranja/15 text-toro-naranja-hondo dark:text-toro-naranja-claro' : 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'}>
              {borrador.tipo === 'RECURRENTE' ? 'Recurrente' : 'Proyecto'}
            </Badge>
          </div>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
              <th className="py-1">Descripción</th><th>Cant.</th><th>Precio</th><th className="text-right">Total</th>
            </tr></thead>
            <tbody>
              {borrador.lineas.map((l, i) => (
                <tr key={i} className="border-b border-neutral-100 dark:border-neutral-900">
                  <td className="py-1.5">{l.descripcion}</td>
                  <td>{l.cantidad}</td>
                  <td>{dinero(l.precioUnitario, borrador.moneda)}</td>
                  <td className="text-right">{dinero(l.cantidad * l.precioUnitario, borrador.moneda)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="ml-auto w-64 text-sm space-y-1">
            <div className="flex justify-between text-neutral-500"><span>Base</span><span>{dinero(borrador.impuestos.base, borrador.moneda)}</span></div>
            <div className="flex justify-between text-neutral-500"><span>IVA incluido</span><span>{dinero(borrador.impuestos.iva, borrador.moneda)}</span></div>
            <div className="flex justify-between text-neutral-500"><span>ISR estimado</span><span>{dinero(borrador.impuestos.isr, borrador.moneda)}</span></div>
            <div className="flex justify-between font-bold"><span>TOTAL</span><span className="text-[color:var(--accent-from)]">{dinero(borrador.total, borrador.moneda)}</span></div>
          </div>
          {borrador.notas && <p className="text-sm text-neutral-500">{borrador.notas}</p>}
          {puedeEditar && (
            <div className="flex justify-end">
              <button
                className="boton"
                onClick={() => {
                  sessionStorage.setItem('borradorIA', JSON.stringify(borrador));
                  navigate('/cotizaciones/nueva?desdeIA=1');
                }}
              >
                Continuar en el constructor de cotizaciones →
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function BI() {
  const [mensajes, setMensajes] = useState([]);
  const [pregunta, setPregunta] = useState('');
  const [error, setError] = useState(null);
  const finRef = useRef(null);

  useEffect(() => finRef.current?.scrollIntoView({ behavior: 'smooth' }), [mensajes]);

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
          <div className="tarjeta text-sm text-neutral-500">
            Pregunta en lenguaje natural sobre los datos reales del sistema. Por ejemplo:
            <div className="flex flex-wrap gap-2 mt-2">
              {SUGERENCIAS.map((s) => (
                <button key={s} className="boton-secundario !py-1 text-xs" onClick={() => { setMensajes((m) => [...m, { rol: 'yo', texto: s }]); preguntar.mutate(s); }}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {mensajes.map((m, i) => (
          <div key={i} className={`max-w-[85%] px-4 py-2.5 rounded-xl text-sm whitespace-pre-wrap ${
            m.rol === 'yo' ? 'ml-auto bg-[image:var(--accent-grad)] text-white' : 'tarjeta'
          }`}>
            {m.texto}
          </div>
        ))}
        {preguntar.isPending && <div className="tarjeta max-w-[85%] text-sm text-neutral-500">Consultando los datos…</div>}
        <ErrorAviso error={error} />
        <div ref={finRef} />
      </div>
      <form onSubmit={enviar} className="flex gap-2 sticky bottom-0">
        <input className="campo" placeholder="Pregunta sobre tus números…" value={pregunta} onChange={(e) => setPregunta(e.target.value)} />
        <button className="boton" disabled={preguntar.isPending}>Enviar</button>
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
    <div className="max-w-4xl space-y-5">
      {data.aviso && <div className="px-4 py-2.5 rounded-lg bg-yellow-100 text-yellow-800 dark:bg-yellow-900/40 dark:text-yellow-200 text-sm">{data.aviso}</div>}
      {data.sugerencias && (
        <div className="tarjeta">
          <h3 className="font-titulo text-xl mb-2">Sugerencias de reactivación</h3>
          <div className="text-sm whitespace-pre-wrap">{data.sugerencias}</div>
        </div>
      )}
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="tarjeta">
          <h3 className="font-semibold mb-2">Clientes dormidos ({data.clientesDormidos?.length ?? data.dormidos?.length ?? 0})</h3>
          <p className="text-xs text-neutral-500 mb-3">Activos sin proyecto vigente ni oportunidad en 90 días.</p>
          <ul className="space-y-2 text-sm">
            {(data.clientesDormidos || data.dormidos || []).map((c, i) => (
              <li key={i} className="border-b border-neutral-100 dark:border-neutral-900 pb-1.5 last:border-0">
                <span className="font-semibold">{c.nombre}</span> <span className="text-neutral-500">· {c.empresa?.nombre || c.empresa}</span>
                {c.ultimoProyecto && <div className="text-xs text-neutral-500">Último: {c.ultimoProyecto.nombre} ({c.ultimoProyecto.estado})</div>}
              </li>
            ))}
            {(data.clientesDormidos || data.dormidos || []).length === 0 && <li className="text-neutral-500">Ninguno — todos los clientes tienen actividad.</li>}
          </ul>
        </div>
        <div className="tarjeta">
          <h3 className="font-semibold mb-2">Negocios perdidos a reactivar ({(data.negociosPerdidos || data.perdidas || []).length})</h3>
          <p className="text-xs text-neutral-500 mb-3">Marcados al mover tarjetas a "Cierre perdido".</p>
          <ul className="space-y-2 text-sm">
            {(data.negociosPerdidos || data.perdidas || []).map((o, i) => (
              <li key={i} className="border-b border-neutral-100 dark:border-neutral-900 pb-1.5 last:border-0">
                <span className="font-semibold">{o.nombre}</span> <span className="text-neutral-500">· {o.cliente?.nombre || o.cliente}</span>
                {o.valorEstimado !== undefined && <span className="text-neutral-500"> · {dinero(o.valorEstimado)}</span>}
                {o.valor !== undefined && <span className="text-neutral-500"> · {dinero(o.valor)}</span>}
                {(o.motivoPerdida || o.motivo) && <div className="text-xs text-red-500">Motivo: {o.motivoPerdida || o.motivo}</div>}
              </li>
            ))}
            {(data.negociosPerdidos || data.perdidas || []).length === 0 && <li className="text-neutral-500">Sin negocios en la lista de reactivación.</li>}
          </ul>
        </div>
      </div>
      <p className="text-sm text-neutral-500">Retoma un negocio creando una nueva oportunidad en el <Link to="/pipeline" className="text-[color:var(--accent-from)] hover:underline">pipeline →</Link></p>
    </div>
  );
}
