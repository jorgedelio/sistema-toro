import { useEffect, useLayoutEffect, useRef, useCallback, useId } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { Portal } from '../ui/Capas';

/*
 * SidebarSpotlight: adaptación vertical de "Liquid Glass Spotlight Navigation"
 * (MIT, Troy Lorents / AutomateFlows; referencia en
 * .referencias/liquid-glass-spotlight-navigation.tsx).
 *
 * Dos señales separadas, como en el original:
 * - El MARCADOR (gota de vidrio crema) marca la ruta actual. Solo se mueve al
 *   navegar: viaja en vertical con una transición de translate/alto y se aplasta
 *   en el eje Y al llegar. Colapsada, es un cuadrado redondeado alrededor del ícono.
 * - La LUZ es solo una franja en el borde izquierdo que sigue la Y del puntero
 *   (o del foco de teclado); los ítems cercanos se aclaran (--lgs-lit: texto e
 *   ícono) según su distancia en Y, sin halo. Al salir vuelve al marcador y se
 *   atenúa. Se recorta a la sidebar; en táctil no hay luz de puntero.
 *
 * Diferencias con el original, a propósito:
 * - Vertical, con los grupos de Toro (sus títulos no se encienden).
 * - Sin cono, resplandor ni reflejo especular en el marcador: solo la franja.
 * - Vidrio crema en claro y vino en oscuro (tokens en toro-glass.css), no ahumado.
 * - Colapsada, la etiqueta (.lgs-chip) viaja a la DERECHA de la luz, en <Portal>:
 *   el aside recorta lo que vive adentro.
 * - El marcador vive DENTRO de la lista con scroll: la acompaña sin JS.
 * - La geometría se mide solo en resize/ruta/scroll; cada cuadro de la luz solo
 *   escribe (nada de lecturas de layout en el rAF). El rAF corre solo mientras la
 *   luz se mueve: en reposo, 0 cuadros. Sin WebGL, canvas de dibujo ni física.
 * - El lente de borde (Chromium) recorta con clip-path en vez de una máscara SVG
 *   de tamaño fijo, y el mapa se reconstruye cuando el tamaño se asienta (al
 *   colapsar, el ancho anima y no tiene sentido rehacerlo en cada cuadro).
 */

const SVG = 'http://www.w3.org/2000/svg';
const FUERZA = 1;          // brillo de la luz explorando; en reposo queda a la mitad
const ALCANCE = 24;        // px más allá del medio alto del ítem que todavía se enciende
const CHIP_MAX = 36;       // px: más lejos que esto del ítem más cercano, sin etiqueta
const ESCRITORIO = '(min-width: 1024px)';
const SOLIDO = '(prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active)';

/**
 * Solo Chromium: curva el fondo a lo largo del borde redondeado y desplaza cada
 * canal de color un poco distinto (franja de vidrio grueso). El mapa depende solo
 * del tamaño. El resto de navegadores y los modos sólidos quedan con el blur.
 */
function useLenteBorde(superficie, svgRef, fuerza, id) {
  useEffect(() => {
    const nodo = superficie.current;
    const svg = svgRef.current;
    const anfitrion = nodo?.parentElement;
    const ua = navigator.userAgent;
    const chromium = /Chrome\/|Chromium\/|Edg\//.test(ua) && !/CriOS|Firefox\//.test(ua);
    if (!nodo || !svg || !anfitrion || !fuerza || !chromium || !CSS.supports?.('backdrop-filter', 'url(#a)')) return undefined;

    const calma = window.matchMedia(SOLIDO);
    let cuadro = 0;
    let espera = 0;
    let firma = '';

    const limpiar = () => {
      nodo.style.removeProperty('--lgs-lente');
      delete anfitrion.dataset.lente;
      svg.replaceChildren();
      firma = '';
    };
    const attrs = (el, valores) => {
      for (const [k, v] of Object.entries(valores)) el.setAttribute(k, v);
      return el;
    };

    const construir = () => {
      cuadro = 0;
      const ancho = nodo.offsetWidth;
      const alto = nodo.offsetHeight;
      if (calma.matches || !ancho || !alto) { limpiar(); return; }
      const radio = Math.min(parseFloat(getComputedStyle(nodo).borderTopLeftRadius) || 0, ancho / 2, alto / 2);
      const siguiente = `${ancho}:${alto}:${radio}`;
      if (siguiente === firma) return;

      // Distancia con signo al borde redondeado (negativa adentro)
      const distancia = (x, y) => {
        const dx = Math.abs(x - ancho / 2) - ancho / 2 + radio;
        const dy = Math.abs(y - alto / 2) - alto / 2 + radio;
        return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - radio;
      };
      const escala = Math.min(0.5, 280 / ancho, 320 / alto);
      const mapa = document.createElement('canvas');
      mapa.width = Math.ceil(ancho * escala);
      mapa.height = Math.ceil(alto * escala);
      const ctx = mapa.getContext('2d');
      if (!ctx) return;
      const img = ctx.createImageData(mapa.width, mapa.height);
      const bisel = Math.min(12, alto / 4);
      for (let f = 0; f < mapa.height; f++) {
        for (let c = 0; c < mapa.width; c++) {
          const x = (c + 0.5) * ancho / mapa.width;
          const y = (f + 0.5) * alto / mapa.height;
          const d = distancia(x, y);
          // Máximo en el borde y nada pasada la profundidad del bisel
          const curva = d < 0 ? (1 - Math.min(1, -d / bisel)) ** 2 : 0;
          const gx = distancia(x + 1, y) - distancia(x - 1, y);
          const gy = distancia(x, y + 1) - distancia(x, y - 1);
          const largo = Math.hypot(gx, gy) || 1;
          const p = (f * mapa.width + c) * 4;
          img.data[p] = 128 + gx / largo * curva * 110;
          img.data[p + 1] = 128 + gy / largo * curva * 110;
          img.data[p + 2] = 128;
          img.data[p + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);

      const filtro = attrs(document.createElementNS(SVG, 'filter'), {
        id: `lgs-lente-${id}`, x: '0', y: '0', width: '100%', height: '100%', 'color-interpolation-filters': 'sRGB',
      });
      filtro.append(attrs(document.createElementNS(SVG, 'feImage'), {
        href: mapa.toDataURL(), width: '100%', height: '100%', preserveAspectRatio: 'none', result: 'mapa',
      }));
      const canales = [
        ['1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0', 1],
        ['0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0', 0.94],
        ['0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0', 0.88],
      ];
      canales.forEach(([matriz, cuanto], i) => {
        filtro.append(
          attrs(document.createElementNS(SVG, 'feDisplacementMap'), {
            in: 'SourceGraphic', in2: 'mapa', scale: String(fuerza * cuanto), xChannelSelector: 'R', yChannelSelector: 'G',
          }),
          attrs(document.createElementNS(SVG, 'feColorMatrix'), { type: 'matrix', values: matriz, result: `c${i}` }),
        );
        if (i === 0) return;
        filtro.append(attrs(document.createElementNS(SVG, 'feBlend'), {
          in: i === 1 ? 'c0' : 'c01', in2: `c${i}`, mode: 'screen', ...(i === 1 ? { result: 'c01' } : {}),
        }));
      });
      svg.replaceChildren(filtro);
      nodo.style.setProperty('--lgs-lente', `url(#lgs-lente-${id})`);
      anfitrion.dataset.lente = '';
      firma = siguiente;
    };

    const programar = () => { if (!cuadro) cuadro = requestAnimationFrame(construir); };
    // Mientras el tamaño cambia (colapsar anima el ancho), el mapa viejo se estira;
    // se rehace una sola vez cuando el tamaño se asienta.
    const alCambiarTamano = () => { clearTimeout(espera); espera = setTimeout(programar, 160); };
    const ro = new ResizeObserver(alCambiarTamano);
    ro.observe(nodo);
    calma.addEventListener('change', programar);
    programar();
    return () => {
      cancelAnimationFrame(cuadro);
      clearTimeout(espera);
      ro.disconnect();
      calma.removeEventListener('change', programar);
      limpiar();
    };
  }, [superficie, svgRef, fuerza, id]);
}

export default function SidebarSpotlight({ secciones, colapsada, abierta, onCerrar, onAlternar, children }) {
  const { pathname } = useLocation();
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const asideRef = useRef(null);
  const superficieRef = useRef(null);
  const svgRef = useRef(null);
  const navRef = useRef(null);
  const marcadorRef = useRef(null);
  const chipRef = useRef(null);

  const luz = useRef(null);                       // { x, y, p } dibujada
  const meta = useRef({ x: 0, y: 0, p: 0 });      // hacia dónde va
  const cuadro = useRef(0);
  const sello = useRef(0);
  const explorando = useRef(false);
  const reducido = useRef(false);
  const escritorio = useRef(null);                // MediaQueryList (leerla no toca el layout)
  const caja = useRef(null);                      // rect del aside, para el chip en portal
  // Geometría cacheada: se mide en resize/ruta; scrollTop se actualiza en el scroll
  const geo = useRef({ navTop: 0, navLeft: 0, scroll: 0, enlaces: [], activo: -1 });

  useLenteBorde(superficieRef, svgRef, 18, id);

  /* ---- dibujo: solo escrituras ---- */
  const dibujar = useCallback((l) => {
    const aside = asideRef.current;
    if (!aside) return;
    aside.style.setProperty('--lgs-y', `${l.y.toFixed(1)}px`);
    aside.style.setProperty('--lgs-power', l.p.toFixed(3));
    const g = geo.current;
    const base = g.navTop - g.scroll;
    let mejor = -1;
    let dist = Infinity;
    g.enlaces.forEach((e, i) => {
      const d = Math.abs(base + e.top + e.h / 2 - l.y);
      const lit = Math.max(0, 1 - d / (e.h / 2 + ALCANCE)) * Math.min(1, l.p);
      if (lit !== e.lit) { e.el.style.setProperty('--lgs-lit', lit.toFixed(3)); e.lit = lit; }
      if (d < dist) { dist = d; mejor = i; }
    });
    const chip = chipRef.current;
    if (chip) {
      const ver = explorando.current && dist <= CHIP_MAX && escritorio.current?.matches && caja.current;
      if (ver) {
        const r = caja.current;
        chip.style.translate = `${Math.round(r.right + 12)}px ${Math.round(r.top + r.borde + l.y)}px`;
        const texto = g.enlaces[mejor].nombre;
        if (chip.textContent !== texto) chip.textContent = texto;
        chip.dataset.visible = '';
      } else {
        delete chip.dataset.visible;
      }
    }
  }, []);

  /* ---- la luz se desliza hacia su meta y el loop se detiene al llegar ---- */
  const correr = useCallback(() => {
    if (cuadro.current) return;
    sello.current = performance.now();
    const paso = (t) => {
      const actual = luz.current ?? { ...meta.current };
      const m = meta.current;
      const mezcla = reducido.current ? 1 : 1 - Math.exp(-Math.max(0, t - sello.current) / 70);
      sello.current = t;
      const sig = {
        x: actual.x + (m.x - actual.x) * mezcla,
        y: actual.y + (m.y - actual.y) * mezcla,
        p: actual.p + (m.p - actual.p) * mezcla,
      };
      const llego = Math.abs(sig.x - m.x) < 0.2 && Math.abs(sig.y - m.y) < 0.2 && Math.abs(sig.p - m.p) < 0.005;
      luz.current = llego ? { ...m } : sig;
      dibujar(luz.current);
      cuadro.current = llego ? 0 : requestAnimationFrame(paso);
    };
    cuadro.current = requestAnimationFrame(paso);
  }, [dibujar]);

  const centroDe = (i) => {
    const g = geo.current;
    const e = g.enlaces[i];
    return { x: g.navLeft + e.left + e.w / 2, y: g.navTop - g.scroll + e.top + e.h / 2 };
  };
  const metaReposo = () => {
    const g = geo.current;
    return g.activo >= 0 && g.enlaces[g.activo]
      ? { ...centroDe(g.activo), p: FUERZA * 0.5 }
      : { ...meta.current, p: 0 };
  };
  const explorar = (si) => {
    explorando.current = si;
    if (si) asideRef.current?.setAttribute('data-explorando', '');
    else asideRef.current?.removeAttribute('data-explorando');
  };

  // A casa: sobre el marcador y atenuada; sin ruta en la sidebar, se apaga
  const reposar = useCallback(() => {
    explorar(false);
    meta.current = metaReposo();
    correr();
  }, [correr]);

  /* ---- medir y colocar el marcador ---- */
  const medir = useCallback((animar) => {
    const aside = asideRef.current;
    const nav = navRef.current;
    const m = marcadorRef.current;
    if (!aside || !nav) return;
    const anchors = [...nav.querySelectorAll('a')];
    const viejos = geo.current.enlaces;
    const g = {
      navTop: nav.offsetTop,
      navLeft: nav.offsetLeft,
      scroll: nav.scrollTop,
      enlaces: anchors.map((a, i) => ({
        el: a, nombre: a.querySelector('.tg-nav-texto')?.textContent ?? '',
        top: a.offsetTop, left: a.offsetLeft, w: a.offsetWidth, h: a.offsetHeight,
        lit: viejos[i]?.el === a ? viejos[i].lit : undefined,
      })),
      activo: anchors.findIndex((a) => a.getAttribute('aria-current') === 'page'),
    };
    geo.current = g;

    if (m) {
      const e = g.enlaces[g.activo];
      if (!e) {
        m.style.opacity = '0';
      } else {
        const compacto = aside.hasAttribute('data-colapsada') && escritorio.current?.matches;
        const lado = e.h;
        const ancho = compacto ? lado : e.w;
        const x = compacto ? e.left + (e.w - lado) / 2 : e.left;
        const destino = `${x}px ${e.top}px`;
        const mover = animar && !reducido.current && aside.dataset.lista !== undefined
          && m.style.opacity === '1' && m.style.translate !== destino;
        // Solo la navegación anima; resize y colapsar colocan sin transición
        m.style.transition = mover ? '' : 'none';
        if (mover) {
          // La gota se estira en Y mientras viaja y se aplasta al aterrizar
          m.animate(
            [{ scale: '1 1' }, { scale: '.95 1.16', offset: 0.35 }, { scale: '1.05 .88', offset: 0.75 }, { scale: '1 1' }],
            { duration: 520, easing: 'ease-out' },
          );
        }
        m.style.translate = destino;
        m.style.inlineSize = `${ancho}px`;
        m.style.blockSize = `${lado}px`;
        m.style.opacity = '1';
      }
    }
    if (explorando.current) { if (luz.current) dibujar(luz.current); } else reposar();
    aside.dataset.lista = '';
  }, [dibujar, reposar]);

  /* ---- montaje ---- */
  useEffect(() => {
    escritorio.current = window.matchMedia(ESCRITORIO);
    const mm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const alMovimiento = () => { reducido.current = mm.matches; };
    alMovimiento();
    mm.addEventListener('change', alMovimiento);
    const alEscritorio = () => medir(false);
    escritorio.current.addEventListener('change', alEscritorio);
    const ro = new ResizeObserver(() => medir(false));
    if (navRef.current) ro.observe(navRef.current);
    if (asideRef.current) ro.observe(asideRef.current);
    return () => {
      mm.removeEventListener('change', alMovimiento);
      escritorio.current.removeEventListener('change', alEscritorio);
      ro.disconnect();
      cancelAnimationFrame(cuadro.current);
      cuadro.current = 0;
    };
  }, [medir]);

  // La ruta decide el ítem activo (aria-current de NavLink), nunca estado propio
  useLayoutEffect(() => { medir(true); }, [pathname, medir]);
  useLayoutEffect(() => { medir(false); }, [colapsada, medir]);
  // Al abrir el cajón móvil, el ítem activo a la vista (el scroll mueve marcador y luz)
  useEffect(() => {
    if (abierta) navRef.current?.querySelector('a[aria-current="page"]')?.scrollIntoView({ block: 'nearest' });
  }, [abierta]);

  /* ---- interacción ---- */
  const guardarCaja = () => {
    const a = asideRef.current;
    const r = a.getBoundingClientRect();
    caja.current = { right: r.right, top: r.top, borde: a.clientTop, left: r.left, ancho: r.width };
    return r;
  };
  const onPointerMove = (e) => {
    if (e.pointerType === 'touch') return;
    const a = asideRef.current;
    const r = guardarCaja();
    // Un marco de vista previa puede escalar la página: pasar de px de pantalla a px de layout
    const esc = r.width / a.offsetWidth || 1;
    meta.current = { x: (e.clientX - r.left) / esc - a.clientLeft, y: (e.clientY - r.top) / esc - a.clientTop, p: FUERZA };
    explorar(true);
    correr();
  };
  const irAEnlace = (el) => {
    const i = geo.current.enlaces.findIndex((e) => e.el === el);
    if (i < 0) return false;
    guardarCaja();
    meta.current = { ...centroDe(i), p: FUERZA };
    explorar(true);
    correr();
    return true;
  };
  const onPointerLeave = () => {
    const foco = asideRef.current?.querySelector('a:focus-visible');
    if (!foco || !irAEnlace(foco)) reposar();
  };
  const onFocus = (e) => {
    const a = e.target.closest?.('a');
    if (a && a.matches(':focus-visible')) irAEnlace(a);
  };
  const onBlur = (e) => {
    if (!asideRef.current.contains(e.relatedTarget) && !asideRef.current.matches(':hover')) reposar();
  };
  const onScroll = () => {
    geo.current.scroll = navRef.current.scrollTop;
    if (explorando.current) {
      // focus() dispara el evento y DESPUÉS desplaza al ítem: con foco de teclado
      // (y sin puntero encima) la luz se vuelve a apuntar al ítem ya desplazado
      const foco = navRef.current.querySelector('a:focus-visible');
      if (foco && !asideRef.current.matches(':hover')) irAEnlace(foco);
      else if (luz.current) dibujar(luz.current);
    } else {
      // En reposo la luz acompaña al marcador rígidamente, sin deslizarse
      meta.current = metaReposo();
      luz.current = { ...meta.current };
      dibujar(luz.current);
    }
  };

  // Flechas arriba/abajo (e Inicio/Fin) mueven el foco entre ítems; Enter navega (nativo)
  const onKeyDown = (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    const lista = [...navRef.current.querySelectorAll('a')];
    if (!lista.length) return;
    e.preventDefault();
    const i = lista.indexOf(document.activeElement);
    let n;
    if (e.key === 'Home') n = 0;
    else if (e.key === 'End') n = lista.length - 1;
    else if (i === -1) n = e.key === 'ArrowDown' ? 0 : lista.length - 1;
    else n = (i + (e.key === 'ArrowDown' ? 1 : -1) + lista.length) % lista.length;
    lista[n].focus();
  };

  return (
    <aside
      ref={asideRef}
      className="tg-sidebar lgs"
      data-colapsada={colapsada ? '' : undefined}
      data-abierta={abierta ? '' : undefined}
      aria-label="Navegación principal"
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onFocus={onFocus}
      onBlur={onBlur}
    >
      {/* React no maneja los hijos de este svg: los escribe useLenteBorde */}
      <svg ref={svgRef} width="0" height="0" className="absolute" aria-hidden="true" focusable="false" />
      <div ref={superficieRef} className="lgs-surface" aria-hidden="true" />
      <div className="lgs-fx" aria-hidden="true">
        <span className="lgs-fuente" />
      </div>

      <div className="tg-solo-movil items-center justify-between px-4 pt-4 pb-1">
        <span className="text-sm font-semibold">Menú</span>
        <button type="button" className="tg-icono-boton chico" onClick={onCerrar} aria-label="Cerrar menú"><X /></button>
      </div>
      <nav ref={navRef} className="tg-nav" onScroll={onScroll} onKeyDown={onKeyDown}>
        <span ref={marcadorRef} className="lgs-marcador" aria-hidden="true" />
        {secciones.map((sec) => (
          <div key={sec.titulo} className="tg-nav-grupo">
            <div className="tg-nav-titulo">{sec.titulo}</div>
            {sec.enlaces.map((e) => (
              <NavLink
                key={e.a}
                to={e.a}
                end={e.a === '/'}
                onClick={onCerrar}
                // Con insignia, el lector la escucha junto al nombre (p. ej. "Facturas, 2 vencidas")
                aria-label={e.insignia ? `${e.nombre}, ${e.insignia}` : undefined}
              >
                {({ isActive }) => (
                  <>
                    <span className="tg-chip-icono chico" data-vivo={isActive ? '' : undefined} aria-hidden="true">
                      <e.Icono />
                      {e.insignia && <span className="lgs-insignia" />}
                    </span>
                    {/* Colapsada se oculta solo visualmente: los íconos conservan su nombre */}
                    <span className="tg-nav-texto">{e.nombre}</span>
                    {e.contador > 0 && <span className="tg-nav-contador" aria-hidden="true">{e.contador > 99 ? '99+' : e.contador}</span>}
                  </>
                )}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <div className="tg-sidebar-pie">
        {children}
        <button
          type="button"
          onClick={onAlternar}
          className="tg-icono-boton chico tg-boton-colapsar"
          title={colapsada ? 'Expandir menú' : 'Colapsar menú'}
          aria-label={colapsada ? 'Expandir menú' : 'Colapsar menú'}
          aria-expanded={!colapsada}
        >
          {colapsada ? <PanelLeftOpen /> : <PanelLeftClose />}
        </button>
      </div>
      {/* Etiqueta de la sidebar colapsada: viaja a la derecha de la luz. En portal,
          porque el aside recorta; el texto lo escribe dibujar() (sin renders por cuadro). */}
      {colapsada && <Portal><span ref={chipRef} className="lgs-chip" aria-hidden="true" /></Portal>}
    </aside>
  );
}
