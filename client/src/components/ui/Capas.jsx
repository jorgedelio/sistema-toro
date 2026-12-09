import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

// Capas flotantes de Toro Glass. Todo lo que flota (menús, popovers, comboboxes,
// diálogos, cajones, toasts, tooltips) se monta en document.body con <Portal>.
// Barra superior, sidebar y escenario llevan backdrop-filter: eso crea un bloque
// contenedor para los `fixed` y un contexto de apilamiento propio, así que una capa
// que viva dentro queda recortada o tapada por lo que viene después en el DOM.
// La escala de z-index son los tokens --tg-z-* de theme/toro-glass.css.

// `.tg-capas` es display: contents: no crea caja ni contexto de apilamiento, solo
// hereda color/tipografía del sistema a lo que se monte fuera de .tg-app.
export function Portal({ children }) {
  if (typeof document === 'undefined') return children;
  return createPortal(<div className="tg-capas">{children}</div>, document.body);
}

const MARGEN = 8; // distancia mínima al borde de la ventana
const SEPARACION = 6; // entre el disparador y el panel
const ENFOCABLES = 'button:not([disabled]), a[href], [role="menuitem"], [role="option"]';

const items = (panel) => [...panel.querySelectorAll(ENFOCABLES)].filter((el) => el.offsetParent !== null);

// Mueve el foco entre los ítems del panel. Lo usan los inputs de los comboboxes
// (flecha abajo desde el input entra al panel).
export function enfocarItem(panel, cual = 'primero') {
  if (!panel) return;
  const lista = items(panel);
  (cual === 'ultimo' ? lista[lista.length - 1] : lista[0])?.focus();
}

// Ancestros que recortan (scroll/hidden): si el disparador sale de la zona visible
// de cualquiera, el panel se oculta (si no, flotaría sobre la barra superior
// siguiendo a un botón invisible).
function recortes(el) {
  const lista = [];
  for (let n = el?.parentElement; n && n !== document.body; n = n.parentElement) {
    const { overflowY, overflowX } = getComputedStyle(n);
    if (/(auto|scroll|hidden|clip)/.test(overflowY + overflowX)) lista.push(n);
  }
  return lista;
}

function useEsMovil() {
  const consulta = '(max-width: 639px)';
  const [movil, setMovil] = useState(() => typeof window !== 'undefined' && window.matchMedia(consulta).matches);
  useEffect(() => {
    const mq = window.matchMedia(consulta);
    const h = () => setMovil(mq.matches);
    mq.addEventListener('change', h);
    return () => mq.removeEventListener('change', h);
  }, []);
  return movil;
}

/**
 * Panel flotante posicionado respecto de su disparador (en portal).
 * - `ancla`: ref del disparador (o del contenedor input+botón en un combobox). Un
 *   mousedown dentro del ancla no cuenta como "clic afuera".
 * - `alinear`: 'inicio' (borde izquierdo con el del ancla) | 'fin' (borde derecho).
 *   Si no cabe a la derecha se alinea a la izquierda, y viceversa.
 * - Abre hacia abajo; si no cabe y arriba hay más espacio, hacia arriba. La altura
 *   se limita al espacio disponible (el panel hace scroll).
 * - `ancho="ancla"`: mismo ancho que el disparador (comboboxes).
 * - `hoja`: en móvil (< 640px) se abre como hoja inferior de ancho completo.
 * - `enfocar`: al abrir, el foco pasa al primer ítem (menús). Los comboboxes lo
 *   apagan: el foco se queda en el input.
 * - `entrada`: ref del input del combobox; flecha arriba desde el primer ítem vuelve ahí.
 * Esc y clic afuera llaman a `onCerrar`. Al cerrar, si el foco estaba en el panel
 * (o se perdió), vuelve al disparador.
 */
export function Flotante({
  ancla, onCerrar, id, alinear = 'inicio', ancho, hoja = false, enfocar = true, entrada,
  className = '', style, role, etiqueta, children,
}) {
  const panel = useRef(null);
  const movil = useEsMovil();
  const comoHoja = hoja && movil;
  const cerrar = useRef(onCerrar);
  cerrar.current = onCerrar;

  // Posición: se escribe directo en el estilo (sin estado) para no re-renderizar
  // en cada scroll.
  useLayoutEffect(() => {
    const p = panel.current;
    const a = ancla.current;
    if (!p || !a) return undefined;
    // Dentro de un modal o cajón, el panel tiene que quedar encima de esa capa
    if (a.closest('.tg-dialogo, .tg-cajon, .tg-capa')) p.dataset.enCapa = '';
    if (comoHoja) return undefined;
    const cajas = recortes(a);

    const colocar = () => {
      const r = a.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const fuera = cajas.some((caja) => {
        const c = caja.getBoundingClientRect();
        return r.bottom < c.top || r.top > c.bottom || r.right < c.left || r.left > c.right;
      });
      p.style.visibility = fuera ? 'hidden' : '';
      if (ancho === 'ancla') p.style.width = `${r.width}px`;
      p.style.maxHeight = '';
      const w = p.offsetWidth;
      const h = p.offsetHeight;
      const abajo = vh - r.bottom - SEPARACION - MARGEN;
      const arriba = r.top - SEPARACION - MARGEN;
      const haciaArriba = h > abajo && arriba > abajo;
      // Alto final: lo que mide, limitado al espacio del lado elegido (mínimo 120px)
      const alto = Math.min(h, Math.max(haciaArriba ? arriba : abajo, 120));
      p.style.maxHeight = `${alto}px`;
      p.style.top = `${haciaArriba ? r.top - SEPARACION - alto : r.bottom + SEPARACION}px`;
      let left = alinear === 'fin' ? r.right - w : r.left;
      if (left + w > vw - MARGEN) left = r.right - w; // no cabe a la derecha
      if (left < MARGEN) left = r.left; // no cabe a la izquierda
      p.style.left = `${Math.max(MARGEN, Math.min(left, vw - MARGEN - w))}px`;
      p.dataset.lado = haciaArriba ? 'arriba' : 'abajo';
    };
    colocar();

    const enScroll = (e) => { if (!p.contains(e.target)) colocar(); };
    window.addEventListener('scroll', enScroll, true);
    window.addEventListener('resize', colocar);
    const ro = new ResizeObserver(colocar);
    ro.observe(p);
    ro.observe(a);
    return () => {
      window.removeEventListener('scroll', enScroll, true);
      window.removeEventListener('resize', colocar);
      ro.disconnect();
    };
  }, [ancla, alinear, ancho, comoHoja]);

  // Clic afuera y Esc. Esc se atrapa en captura y no sigue: si el panel vive en un
  // modal, Esc cierra solo el panel y no el modal.
  useEffect(() => {
    const fuera = (e) => {
      if (panel.current?.contains(e.target) || ancla.current?.contains(e.target)) return;
      cerrar.current();
    };
    const esc = (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      e.preventDefault();
      cerrar.current('esc');
    };
    document.addEventListener('mousedown', fuera);
    window.addEventListener('keydown', esc, true);
    return () => {
      document.removeEventListener('mousedown', fuera);
      window.removeEventListener('keydown', esc, true);
    };
  }, [ancla]);

  // Foco: entra al primer ítem al abrir (menús) y vuelve al disparador al cerrar.
  useEffect(() => {
    const p = panel.current;
    const disparador = () => {
      const a = ancla.current;
      if (!a) return null;
      return a.matches('button, input, a[href]') ? a : a.querySelector('input, button');
    };
    if (enfocar) enfocarItem(p);
    return () => {
      const estabaDentro = p?.contains(document.activeElement);
      setTimeout(() => {
        // Sigue montado: no se cerró (StrictMode re-ejecuta el efecto en desarrollo)
        if (p?.isConnected) return;
        if (estabaDentro || document.activeElement === document.body) disparador()?.focus();
      }, 0);
    };
  }, [ancla, enfocar]);

  // Flechas entre ítems (no dentro de campos, para no robarle el cursor a un input)
  const teclas = (e) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    if (e.target.matches('input, textarea, select')) return;
    const lista = items(panel.current);
    if (!lista.length) return;
    e.preventDefault();
    const i = lista.indexOf(document.activeElement);
    if (e.key === 'Home') return lista[0].focus();
    if (e.key === 'End') return lista[lista.length - 1].focus();
    if (e.key === 'ArrowUp' && i <= 0 && entrada?.current) return entrada.current.focus();
    const sig = e.key === 'ArrowDown' ? (i + 1) % lista.length : (i - 1 + lista.length) % lista.length;
    lista[i < 0 ? 0 : sig].focus();
  };

  return (
    <Portal>
      {comoHoja && <div className="tg-capa tg-hoja-capa" aria-hidden="true" />}
      <div
        ref={panel}
        id={id}
        role={role}
        aria-label={etiqueta}
        className={`tg-menu ${comoHoja ? 'tg-hoja' : 'tg-flotante'} ${className}`}
        style={style}
        onKeyDown={teclas}
      >
        {children}
      </div>
    </Portal>
  );
}
