import { useEffect, useId, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Info, Pencil, Trash2, TriangleAlert, X } from 'lucide-react';
import { moduloDePath } from '../../theme/modulos';
import { tonoDeClase } from '../../utils/tonos';

// Operaciones de la celda de resumen (patrón Notion), reutilizadas por las tablas
export const CALCULOS = {
  SUMA: { etiqueta: 'Suma', fn: (xs) => xs.reduce((s, x) => s + x, 0) },
  PROMEDIO: { etiqueta: 'Promedio', fn: (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0) },
  MINIMO: { etiqueta: 'Mínimo', fn: (xs) => (xs.length ? Math.min(...xs) : 0) },
  MAXIMO: { etiqueta: 'Máximo', fn: (xs) => (xs.length ? Math.max(...xs) : 0) },
};

// Disparador tipo Notion: al hacer clic abre un menú para cambiar entre
// Suma / Promedio / Mínimo / Máximo. Con `valor` pinta el resumen estándar
// (cálculo + `sufijo` arriba, cifra abajo); `children` queda para casos a medida.
export function CalcDropdown({ calculo, setCalculo, children, valor, sufijo }) {
  const [abierto, setAbierto] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (e) => { if (ref.current && !ref.current.contains(e.target)) setAbierto(false); };
    window.addEventListener('mousedown', fuera);
    return () => window.removeEventListener('mousedown', fuera);
  }, [abierto]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setAbierto((a) => !a)}
        className="block text-left rounded-xl px-2 py-1 -mx-2 hover:bg-tg-inner transition"
        title="Cambiar cálculo"
        aria-haspopup="menu"
        aria-expanded={abierto}
      >
        {children ?? (
          <>
            <span className="block text-xs font-medium text-tg-muted">{CALCULOS[calculo].etiqueta}{sufijo ? ` ${sufijo}` : ''}</span>
            <span className="block font-bold text-tg-ink whitespace-nowrap">{valor}</span>
          </>
        )}
      </button>
      {abierto && (
        <div className="tg-menu absolute bottom-full left-0 mb-1 z-20 min-w-[150px] p-1">
          {Object.entries(CALCULOS).map(([clave, { etiqueta }]) => (
            <button
              key={clave}
              type="button"
              onClick={() => { setCalculo(clave); setAbierto(false); }}
              className={`tg-menu-item !min-h-[36px] ${clave === calculo ? 'font-semibold text-tg-accent-text' : ''}`}
            >
              {etiqueta}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// Encabezado de vista (Toro Glass, como .gd-view-head): chip con el ícono del módulo
// (único uso de su color), título grande y descripción opcional; acciones a la derecha.
// El ícono se deriva de la ruta actual; se puede sobreescribir con `icono`.
export function Titulo({ children, accion, icono, descripcion }) {
  const { pathname } = useLocation();
  const mod = moduloDePath(pathname);
  return (
    <header className="tg-vista-cabeza">
      <div className="flex items-center gap-3.5 min-w-0">
        <span className="tg-vista-icono" aria-hidden="true">
          {icono ? <span className="text-xl" style={{ color: mod.from }}>{icono}</span>
            : mod.Icono && <mod.Icono size={22} style={{ color: mod.from }} />}
        </span>
        <div className="min-w-0">
          <h1 className="truncate">{children}</h1>
          {descripcion && <p>{descripcion}</p>}
        </div>
      </div>
      {accion && <div className="tg-vista-acciones">{accion}</div>}
    </header>
  );
}

// Panel con cabecera (título + subtítulo + acción), como .gd-panel
export function Panel({ titulo, subtitulo, accion, className = '', children, style }) {
  return (
    <section className={`tarjeta ${className}`} style={style}>
      {(titulo || accion) && (
        <header className="tg-panel-cabeza">
          <div className="min-w-0">
            {titulo && <h2>{titulo}</h2>}
            {subtitulo && <p>{subtitulo}</p>}
          </div>
          {accion}
        </header>
      )}
      {children}
    </section>
  );
}

// Control segmentado (períodos y filtros), como .gd-period.
// opciones: [{ valor, etiqueta }]; `etiqueta` del grupo para lectores de pantalla.
export function Segmentado({ opciones, valor, onCambiar, etiqueta, deshabilitado }) {
  return (
    <div className="tg-segmento" role="group" aria-label={etiqueta}>
      {opciones.map((o) => (
        <button
          key={o.valor}
          type="button"
          aria-pressed={o.valor === valor}
          disabled={deshabilitado}
          onClick={() => onCambiar(o.valor)}
        >
          {o.etiqueta}
        </button>
      ))}
    </div>
  );
}

// Capas (modal, cajón) se montan en la raíz .tg-app: dentro del escenario, su
// backdrop-filter haría de bloque contenedor de los `fixed` y la capa no cubriría
// barra superior ni sidebar.
function enRaiz(nodo) {
  const raiz = typeof document !== 'undefined' && (document.querySelector('.tg-app') || document.body);
  return raiz ? createPortal(nodo, raiz) : nodo;
}

export function Modal({ abierto, titulo, onCerrar, children, ancho = 'max-w-lg' }) {
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onCerrar();
    if (abierto) window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [abierto, onCerrar]);

  if (!abierto) return null;
  return enRaiz(
    <div className="tg-capa flex items-start justify-center p-3 sm:p-4 overflow-y-auto" onClick={onCerrar}>
      <div
        className={`tg-dialogo w-full ${ancho} mt-6 sm:mt-10 p-5 sm:p-6`}
        role="dialog"
        aria-modal="true"
        aria-label={typeof titulo === 'string' ? titulo : undefined}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="tg-dialogo-cabeza">
          <h3>{titulo}</h3>
          <button type="button" onClick={onCerrar} className="tg-icono-boton" aria-label="Cerrar"><X /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

// Cajón lateral (oportunidad, contacto). `pestanas` = lista de nombres; con ellas el
// cuerpo es el tabpanel de la activa. `acciones` va junto al botón de cerrar y
// `extra` debajo del título (etapa, valor…). Esc y clic en la capa cierran.
export function Cajon({ titulo, subtitulo, onCerrar, acciones, extra, pestanas, pestana, onPestana, children }) {
  const id = useId();
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onCerrar();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onCerrar]);

  // Flechas izquierda/derecha entre pestañas (patrón ARIA de tabs)
  const teclaPestana = (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    const i = pestanas.indexOf(pestana);
    const sig = pestanas[(i + (e.key === 'ArrowRight' ? 1 : -1) + pestanas.length) % pestanas.length];
    onPestana(sig);
    document.getElementById(`${id}-tab-${sig}`)?.focus();
  };

  return enRaiz(
    <>
      <div className="tg-capa" onClick={onCerrar} aria-hidden="true" />
      <aside className="tg-cajon" role="dialog" aria-modal="true" aria-label={typeof titulo === 'string' ? titulo : undefined}>
        <header className="tg-cajon-cabeza" data-pestanas={pestanas ? '' : undefined}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="truncate">{titulo}</h2>
              {subtitulo && <p className="text-sm text-tg-muted mt-0.5">{subtitulo}</p>}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {acciones}
              <button type="button" onClick={onCerrar} className="tg-icono-boton" aria-label="Cerrar"><X /></button>
            </div>
          </div>
          {extra && <div className="mt-3">{extra}</div>}
          {pestanas && (
            <div className="tg-pestanas" role="tablist" onKeyDown={teclaPestana}>
              {pestanas.map((p) => (
                <button
                  key={p}
                  type="button"
                  role="tab"
                  id={`${id}-tab-${p}`}
                  aria-selected={p === pestana}
                  aria-controls={`${id}-panel`}
                  tabIndex={p === pestana ? 0 : -1}
                  onClick={() => onPestana(p)}
                >{p}</button>
              ))}
            </div>
          )}
        </header>
        <div
          className="tg-cajon-cuerpo"
          id={`${id}-panel`}
          role={pestanas ? 'tabpanel' : undefined}
          aria-labelledby={pestanas ? `${id}-tab-${pestana}` : undefined}
        >
          {children}
        </div>
      </aside>
    </>
  );
}

export function Campo({ etiqueta, children }) {
  return (
    <div>
      <label className="etiqueta">{etiqueta}</label>
      {children}
    </div>
  );
}

// Clases de color heredadas que Badge descarta: el tono lo pone .tg-estado
const COLOR_HEREDADO = /^!?(?:dark:)?(?:bg|text)-(?:white|black|neutral|gray|slate|green|emerald|lime|teal|yellow|amber|orange|red|rose|blue|sky|indigo|cyan|violet|purple|pink|fuchsia|toro-[a-z-]+)(?:-\d+)?(?:\/\d+)?$/;

// Badge de estado (.gd-status). `tono`: success | warning | danger | info | accent.
// Compatibilidad: si una página todavía pasa `clase` con colores Tailwind
// (bg-green-100 text-green-700…), se traduce al tono semántico equivalente.
export function Badge({ children, clase = '', tono }) {
  const t = tono || tonoDeClase(clase) || undefined;
  const resto = clase.split(/\s+/).filter((c) => c && !COLOR_HEREDADO.test(c)).join(' ');
  return <span className={`tg-estado ${resto}`} data-tono={t}>{children}</span>;
}

// `plana`: sin tarjeta propia, para meter la tabla dentro de un Panel (no se anidan tarjetas)
export function Tabla({ columnas, children, pie, plana }) {
  return (
    <div className={plana ? 'tg-tabla !p-0' : 'tarjeta tg-tabla'}>
      <table>
        <thead>
          <tr>
            {columnas.map((c, i) => <th key={c || i} scope="col">{c}</th>)}
          </tr>
        </thead>
        <tbody>{children}</tbody>
        {pie && <tfoot>{pie}</tfoot>}
      </table>
    </div>
  );
}

export function Fila({ children, onClick }) {
  return <tr onClick={onClick} data-clic={onClick ? '' : undefined}>{children}</tr>;
}

export function Celda({ children, className = '' }) {
  return <td className={`px-4 py-3 ${className}`}>{children}</td>;
}

// Botones de acción por fila: editar (lápiz) y eliminar (basurero)
// Ícono de duplicar (Copy, line-icon — mismo tamaño que el resto de íconos)
export function IconoDuplicar() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="9" width="13" height="13" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

const CLASE_ACCION_FILA = 'tg-icono-boton chico';

export function BotonesFila({ onEditar, onEliminar, onDuplicar }) {
  return (
    <div className="flex gap-0.5 justify-end items-center">
      {onDuplicar && (
        <button type="button" title="Duplicar" aria-label="Duplicar" className={CLASE_ACCION_FILA}
          onClick={(e) => { e.stopPropagation(); onDuplicar(); }}><IconoDuplicar /></button>
      )}
      {onEditar && (
        <button type="button" title="Editar" aria-label="Editar" className={CLASE_ACCION_FILA}
          onClick={(e) => { e.stopPropagation(); onEditar(); }}><Pencil className="!w-[15px] !h-[15px]" /></button>
      )}
      {onEliminar && (
        <button type="button" title="Eliminar" aria-label="Eliminar" className={`${CLASE_ACCION_FILA} hover:!text-tg-danger`}
          onClick={(e) => { e.stopPropagation(); onEliminar(); }}><Trash2 className="!w-[15px] !h-[15px]" /></button>
      )}
    </div>
  );
}

// Confirmación antes de eliminar
export function Confirmar({ abierto, mensaje, onCerrar, onConfirmar, pendiente, error }) {
  return (
    <Modal abierto={abierto} titulo="¿Eliminar?" onCerrar={onCerrar}>
      <div className="space-y-4">
        <ErrorAviso error={error} />
        <p className="text-sm">{mensaje || 'Esta acción no se puede deshacer.'}</p>
        <div className="flex justify-end gap-2">
          <button className="boton-secundario" onClick={onCerrar}>Cancelar</button>
          <button
            className="boton-peligro"
            disabled={pendiente}
            onClick={onConfirmar}
          >
            {pendiente ? 'Eliminando…' : 'Sí, eliminar'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export function Cargando() {
  return <div className="p-8 text-center text-tg-muted" role="status">Cargando…</div>;
}

export function Vacio({ children }) {
  return <div className="tarjeta p-8 text-center text-tg-muted">{children}</div>;
}

export function ErrorAviso({ error }) {
  if (!error) return null;
  return <Aviso tono="danger" className="mb-3">{error}</Aviso>;
}

const ICONO_AVISO = { success: CheckCircle2, warning: TriangleAlert, danger: TriangleAlert, info: Info };

// Aviso en línea con tono semántico (éxito de una importación, advertencia, error).
export function Aviso({ tono = 'info', children, className = '' }) {
  const Icono = ICONO_AVISO[tono] || Info;
  return (
    <div className={`tg-aviso ${className}`} data-tono={tono} role={tono === 'danger' ? 'alert' : 'status'}>
      <Icono aria-hidden="true" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

// Interruptor accesible (role="switch"). `etiquetas`: [encendido, apagado].
// Detiene la propagación para poder vivir dentro de una fila clicable.
export function Interruptor({ activo, onCambiar, etiquetas = ['Activo', 'Inactivo'], titulo, deshabilitado }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={!!activo}
      title={titulo}
      disabled={deshabilitado}
      onClick={(e) => { e.stopPropagation(); onCambiar(!activo); }}
      className="tg-switch"
    >
      <span className="tg-switch-pista" aria-hidden="true" />
      <span className="tg-switch-texto">{activo ? etiquetas[0] : etiquetas[1]}</span>
    </button>
  );
}

// Enlace "← Volver" de las vistas de detalle.
export function Volver({ to, children }) {
  return <Link to={to} className="tg-volver"><ArrowLeft aria-hidden="true" />{children}</Link>;
}

// Ficha de datos: pares etiqueta–valor en una sola superficie.
// items: [{ etiqueta, valor, sub }]; los vacíos muestran "—".
export function Datos({ items }) {
  return (
    <dl className="tg-datos">
      {items.map((it) => (
        <div key={it.etiqueta} className="min-w-0">
          <dt>{it.etiqueta}</dt>
          <dd>
            {it.valor ?? '—'}
            {it.sub && <small>{it.sub}</small>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

// Paginación con selector de tamaño. `nombre`: sustantivo plural ("clientes").
export function Paginacion({ pagina, totalPaginas, onPagina, desde, hasta, total, tamano, onTamano, nombre = 'registros' }) {
  return (
    <nav className="tg-paginacion" aria-label="Paginación">
      <div className="flex flex-wrap items-center gap-2">
        <span>Mostrando {desde}–{hasta} de {total} {nombre}</span>
        {onTamano && (
          <select className="tg-pildora-select" aria-label="Filas por página" value={tamano} onChange={(e) => onTamano(Number(e.target.value))}>
            {[10, 25, 50].map((n) => <option key={n} value={n}>{n} por página</option>)}
          </select>
        )}
      </div>
      <div className="tg-paginas">
        <button type="button" className="tg-boton-texto" disabled={pagina <= 1} onClick={() => onPagina(pagina - 1)}>Anterior</button>
        {Array.from({ length: totalPaginas }, (_, i) => i + 1).map((n) => (
          <button key={n} type="button" data-pagina={n} aria-current={n === pagina ? 'page' : undefined}
            aria-label={`Página ${n}`} onClick={() => onPagina(n)}>{n}</button>
        ))}
        <button type="button" className="tg-boton-texto" disabled={pagina >= totalPaginas} onClick={() => onPagina(pagina + 1)}>Siguiente</button>
      </div>
    </nav>
  );
}
