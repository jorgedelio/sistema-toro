import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import './auth.css';
// Inline (no <img>): así corren las animaciones internas del toro y su media query de
// movimiento reducido. Assets locales y de confianza, sin datos de usuario.
import toroAnimado from '../assets/toro-animado.svg?raw';
import logoToro from '../assets/toro-logo-crema.svg?raw';

// Marco compartido por las pantallas de autenticación (login, recuperar, restablecer y
// crear contraseña). Referencia visual: un sign-in de 21st.dev, reconstruido con la
// marca Toro (ver auth.css): una tecla con el toro animado bajo un haz de
// luz, polvo en suspensión y, dentro del cono de sombra, el logo y el formulario. Cada pantalla pone
// solo su contenido; la escena vive aquí.
//
// Fondo vino fijo: no sigue el tema claro/oscuro del sistema (por eso no hay toggle).

const reducirMovimiento = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Puntero → --lx/--ly (-1…1) con suavizado (lerp 0.08). El loop se duerme cuando la
// escena ya llegó al objetivo, para no recalcular estilos en reposo.
function usePuntero(ref) {
  useEffect(() => {
    const el = ref.current;
    if (!el || reducirMovimiento()) return;
    let lx = 0, ly = 0, objX = 0, objY = 0, frame = null;
    const paso = () => {
      lx += (objX - lx) * 0.08;
      ly += (objY - ly) * 0.08;
      el.style.setProperty('--lx', lx.toFixed(4));
      el.style.setProperty('--ly', ly.toFixed(4));
      frame = Math.abs(objX - lx) + Math.abs(objY - ly) > 0.001 ? requestAnimationFrame(paso) : null;
    };
    const despertar = () => { if (frame === null) frame = requestAnimationFrame(paso); };
    const mover = (e) => {
      const r = el.getBoundingClientRect();
      objX = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
      objY = Math.max(-1, Math.min(1, ((e.clientY - r.top) / Math.min(r.height, window.innerHeight)) * 2 - 1));
      despertar();
    };
    const salir = () => { objX = 0; objY = 0; despertar(); };
    el.addEventListener('pointermove', mover);
    el.addEventListener('pointerleave', salir);
    return () => {
      el.removeEventListener('pointermove', mover);
      el.removeEventListener('pointerleave', salir);
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [ref]);
}

// Polvo crema flotando dentro del haz de luz. ≤ 60 partículas, se pausa con la pestaña
// oculta; con movimiento reducido se dibuja un solo cuadro estático.
function usePolvo(canvasRef, escenaRef) {
  useEffect(() => {
    const canvas = canvasRef.current;
    const escena = escenaRef.current;
    if (!canvas || !escena) return;
    const ctx = canvas.getContext('2d');
    const estatico = reducirMovimiento();
    let w = 0, h = 0, haz = { x: 0, arriba: 0, abajo: 0, ancho: 0 };
    let particulas = [];
    let frame = null;

    const medir = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = escena.clientWidth;
      h = escena.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // El haz va de arriba hasta el piso de la tecla.
      const tecla = escena.querySelector('.drop')?.getBoundingClientRect();
      const base = escena.getBoundingClientRect();
      haz = {
        x: tecla ? tecla.left - base.left + tecla.width / 2 : w / 2,
        arriba: 0,
        abajo: tecla ? tecla.bottom - base.top + 30 : h * 0.4,
        ancho: tecla ? Math.max(tecla.width * 1.6, 200) : 300,
      };
      const cantidad = Math.min(60, Math.round((haz.ancho * haz.abajo) / 2600));
      particulas = Array.from({ length: cantidad }, () => nueva(true));
    };

    // Posición dentro del cono: más angosto arriba, más ancho abajo.
    const nueva = (alAzar) => {
      const y = alAzar ? haz.arriba + Math.random() * (haz.abajo - haz.arriba) : haz.abajo;
      return {
        y,
        u: Math.random() * 2 - 1, // -1…1 a lo ancho del cono
        r: 0.5 + Math.random() * 1.2,
        a: 0.08 + Math.random() * 0.3,
        vy: 0.08 + Math.random() * 0.22,
        fase: Math.random() * Math.PI * 2,
      };
    };

    const dibujar = (t) => {
      ctx.clearRect(0, 0, w, h);
      for (const p of particulas) {
        const prof = (p.y - haz.arriba) / Math.max(1, haz.abajo - haz.arriba);
        const mitad = (haz.ancho / 2) * (0.25 + 0.75 * prof);
        const x = haz.x + p.u * mitad + Math.sin(t / 1800 + p.fase) * 6;
        const brillo = p.a * Math.min(1, prof * 3) * (1 - Math.abs(p.u) * 0.6);
        ctx.fillStyle = `rgba(242, 214, 157, ${brillo.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const loop = (t) => {
      for (const p of particulas) {
        p.y -= p.vy;
        if (p.y < haz.arriba) Object.assign(p, nueva(false));
      }
      dibujar(t);
      frame = requestAnimationFrame(loop);
    };

    const arrancar = () => { if (!estatico && frame === null && !document.hidden) frame = requestAnimationFrame(loop); };
    const parar = () => { if (frame !== null) { cancelAnimationFrame(frame); frame = null; } };
    const visibilidad = () => (document.hidden ? parar() : arrancar());

    medir();
    if (estatico) dibujar(0); else arrancar();
    const ro = new ResizeObserver(() => { medir(); if (estatico) dibujar(0); });
    ro.observe(escena);
    document.addEventListener('visibilitychange', visibilidad);
    return () => {
      parar();
      ro.disconnect();
      document.removeEventListener('visibilitychange', visibilidad);
    };
  }, [canvasRef, escenaRef]);
}

// La metadata C2PA del archivo no aporta nada al DOM: se quita al insertarlo.
const sinMetadata = (svg) => svg.replace(/<metadata>[\s\S]*?<\/metadata>/, '');
const TORO_SVG = sinMetadata(toroAnimado);
// En el logo el nombre lo lleva el h1 (aria-label): el SVG queda decorativo.
const LOGO_SVG = sinMetadata(logoToro)
  .replace(' role="img" aria-label="Toro Content Factory"', ' aria-hidden="true" focusable="false"');

// El toro de la tecla es decorativo: el nombre de la marca lo da el logo (h1).
// No se tocan sus keyframes, clip-paths ni transform-origins (vienen verificados
// cuadro por cuadro para que no se abran las uniones al mover cabeza y pata).
function Tecla() {
  return (
    <div className="drop">
      <div className="key">
        <span className="toro" aria-hidden="true" dangerouslySetInnerHTML={{ __html: TORO_SVG }} />
        <span className="sheen" aria-hidden="true" />
      </div>
    </div>
  );
}

function Escena({ canvasRef }) {
  return (
    <>
      <div className="capa floor" />
      <div className="capa beam"><i /></div>
      <canvas ref={canvasRef} className="capa dust" />
      <div className="capa shadow"><i /></div>
    </>
  );
}

function Pelicula() {
  return (
    <>
      <div className="capa vig" />
      <svg className="capa grain">
        <filter id="toro-grano">
          <feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" stitchTiles="stitch" />
        </filter>
        <rect width="100%" height="100%" filter="url(#toro-grano)" />
      </svg>
    </>
  );
}

function Simbolos() {
  const trazo = { fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round', strokeWidth: 1.5 };
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <symbol id="toro-eye" viewBox="0 0 24 24">
        <g {...trazo}>
          <path d="M12 4C7.81811 4 4.97196 6.49956 3.27489 8.70433C2.42496 9.80853 2 10.3606 2 12C2 13.6394 2.42496 14.1915 3.27489 15.2957C4.97196 17.5004 7.81811 20 12 20C16.1819 20 19.028 17.5004 20.7251 15.2957C21.575 14.1915 22 13.6394 22 12C22 10.3606 21.575 9.80853 20.7251 8.70433C19.028 6.49956 16.1819 4 12 4Z" />
          <path d="M15 12C15 13.6569 13.6569 15 12 15C10.3431 15 9 13.6569 9 12C9 10.3431 10.3431 9 12 9C13.6569 9 15 10.3431 15 12Z" />
        </g>
      </symbol>
      <symbol id="toro-eye-off" viewBox="0 0 24 24">
        <g {...trazo}>
          <path d="M9.88 5.08A10.4 10.4 0 0 1 12 4.8c4.18 0 7.03 2.5 8.73 4.7.85 1.1 1.27 1.66 1.27 3.3 0 1.1-.19 1.68-.6 2.32M6.53 6.53C5 7.53 3.95 8.8 3.27 9.5 2.42 10.6 2 11.16 2 12.8c0 1.64.42 2.2 1.27 3.3C4.97 18.3 7.82 20.8 12 20.8c1.94 0 3.6-.54 4.98-1.33" />
          <path d="M9.88 9.88a3 3 0 0 0 4.24 4.24" />
          <path d="M3 3l18 18" />
        </g>
      </symbol>
    </svg>
  );
}

export default function AuthShell({ children }) {
  const escena = useRef(null);
  const polvo = useRef(null);
  usePuntero(escena);
  usePolvo(polvo, escena);

  return (
    <div ref={escena} className="toro-auth">
      <Simbolos />
      <Escena canvasRef={polvo} />
      <div className="contenido">
        <Tecla />
        <main className="stage">{children}</main>
      </div>
      <Pelicula />
    </div>
  );
}

// ── Piezas de las pantallas ─────────────────────────────────────────────────

// Logo TORO + CONTENT FACTORY como encabezado de cada pantalla.
export function Logo() {
  return <h1 className="logo rise" aria-label="Toro Content Factory" dangerouslySetInnerHTML={{ __html: LOGO_SVG }} />;
}

// Qué pantalla es ("Iniciar sesión en Toro", "Recuperar contraseña"…), bajo el logo.
export function Subtitulo({ children }) {
  return <h2 className="sub rise">{children}</h2>;
}

// Texto de apoyo bajo el subtítulo.
export function Descripcion({ children }) {
  return <p className="texto rise">{children}</p>;
}

// Errores del server o de validación. role="alert" para que el lector de pantalla lo anuncie.
export function AvisoError({ error }) {
  if (!error) return null;
  return <div className="aviso aviso-error rise" role="alert">{error}</div>;
}

export function AvisoExito({ children }) {
  return <div className="aviso aviso-exito rise" role="status">{children}</div>;
}

// Píldora crema. `to` → <Link> del router; `href` → <a>; si no, <button>.
// `cargando` deshabilita, marca aria-busy y muestra el spinner.
export function BotonPrincipal({ children, to, href, cargando = false, ...props }) {
  const contenido = (
    <>
      {cargando && <span className="spinner" aria-hidden="true" />}
      <span>{children}</span>
    </>
  );
  if (to) return <Link to={to} className="primario rise" {...props}>{contenido}</Link>;
  if (href) return <a href={href} className="primario rise" {...props}>{contenido}</a>;
  return (
    <button className="primario rise" disabled={cargando} aria-busy={cargando} {...props}>
      {contenido}
    </button>
  );
}

export function EnlaceAuth({ to, children, className = '' }) {
  return <Link to={to} className={`enlace rise ${className}`}>{children}</Link>;
}

// Campo con <label> asociado.
export function CampoAuth({ label, ...inputProps }) {
  const id = useId();
  return (
    <div className="campo-auth rise">
      <label htmlFor={id}>{label}</label>
      <div className="caja">
        <input id={id} {...inputProps} />
      </div>
    </div>
  );
}

// Contraseña con ojo para mostrar/ocultar (alcanzable con teclado).
export function CampoPasswordAuth({ label, valor, onChange, required = true, ...inputProps }) {
  const id = useId();
  const [ver, setVer] = useState(false);
  return (
    <div className="campo-auth rise">
      <label htmlFor={id}>{label}</label>
      <div className="caja">
        <input
          id={id}
          type={ver ? 'text' : 'password'}
          value={valor}
          onChange={onChange}
          required={required}
          {...inputProps}
        />
        <button
          type="button"
          className="ojo"
          onClick={() => setVer((v) => !v)}
          aria-label={ver ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          aria-pressed={ver}
          aria-controls={id}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><use href={`#toro-${ver ? 'eye-off' : 'eye'}`} /></svg>
        </button>
      </div>
    </div>
  );
}
