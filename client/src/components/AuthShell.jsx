import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import './auth.css';

// Marco compartido por las pantallas de autenticación (login, recuperar, restablecer y
// crear contraseña). Referencia visual: un sign-in de 21st.dev, reconstruido con la
// marca Toro (ver auth.css): una tecla con el toro bajo un haz de
// luz, polvo en suspensión y el formulario dentro del cono de sombra. Cada pantalla pone
// solo su contenido; la escena vive aquí.
//
// Fondo vino fijo: no sigue el tema claro/oscuro del sistema (por eso no hay toggle).

// Contorno del toro (client/src/assets/toro-icon-crema.svg, viewBox 0 0 974 641).
const TORO_D = 'M1.1 639.6C-0.2 638.1 3.8 624.6 37.5 517.5C46.5 488.9 57.5 453.6 62 439C66.5 424.4 72.8 404.2 76 394C79.2 383.8 84.6 366.7 87.8 356C91.1 345.3 98.6 321 104.5 302C110.3 283 116.7 262.5 118.5 256.5C120.7 249.4 122.8 244.7 124.2 243.3C127 240.8 122.7 242.2 234 208C284.3 192.5 326.8 179.1 328.5 178.3C332.4 176.3 336.7 172.8 358.5 154C471.1 56.7 552.3 2.8 590.1 0.3C627 -2.2 675.8 36.6 744.8 123C768.1 152.1 766.1 150 770.7 150C772.9 150 776.9 149.4 779.6 148.6C787.7 146.2 800.8 144.7 807.3 145.4C820.8 146.8 836.7 157.7 845.7 171.7C850.3 178.9 851.5 179.4 863.4 178.7C902.9 176.6 945.8 139.4 964.1 91.6C966.5 85.2 968.8 80 969.1 80C973.3 79.9 975.6 120 972.6 141.1C968.2 171.9 952.4 200.5 927.4 222.9C916.6 232.5 894.7 245.4 881.4 250C870.7 253.7 871.3 252.4 870.8 272.2C870.3 291 868.2 302.8 861.9 322C856.4 338.7 856.6 348.9 862.9 373C878 431.8 875.3 440.8 839.4 452.5C825.9 457 808.4 460.3 798.5 460.3C785.2 460.4 779.1 456.8 765.5 441C755.9 429.9 755.6 429.8 747.9 433.8C738.4 438.8 629.8 501.1 621.5 506.3C617.1 509.1 613.4 511.4 613.3 511.5C612.7 511.9 609.9 535.2 608.5 551.8C604.7 597.4 603.8 607.5 602 622.9C600.8 633.8 599.7 639.5 598.8 640.1C596.2 641.8 523.3 641.2 521.6 639.5C519.7 637.6 519.6 637.1 516.5 608C514.3 588.2 506.4 526.6 504.4 513.6L503.8 509.7L488.1 510.3C479.5 510.7 461.3 511.7 447.7 512.5C434 513.3 412.6 514.4 400.2 515C387.7 515.6 371 516.5 363 517C355 517.6 339.5 518.4 328.5 519C317.5 519.5 297.5 520.6 284 521.4C270.5 522.3 251.2 523.4 241 524C215.4 525.4 171.8 527.9 164.2 528.4C160.8 528.6 157.3 529.3 156.5 530C155.6 530.7 146.5 543.5 136.3 558.4C89 627 80.8 638.5 78.7 639.7C75.2 641.6 2.7 641.5 1.1 639.6ZM176.8 639.8C175.1 638.4 175.1 638.3 181 604.5C182 598.5 183.1 591.2 183.5 588.5C183.8 585.8 184.8 581.4 185.6 578.9L187.1 574.2L194.3 573.6C198.3 573.2 208.5 572.5 217 572C225.5 571.5 236.9 570.7 242.2 570.4C250.6 569.8 252 569.9 252 571.2C252 573.1 247.3 613 246 622C245.5 625.6 245 630.6 245 633.2C245 641.3 246.2 641 210.1 641C186.3 641 178 640.7 176.8 639.8ZM729.5 638.5C729 638.3 717.6 638 704.3 637.8C689 637.6 679.6 637 679 636.4C678.4 635.8 674.3 617.3 669.8 595.4C659.1 542.3 659.4 544.2 660.6 542.2C661.2 541.3 672.7 534.2 686.1 526.5C699.5 518.8 715.2 509.7 720.9 506.2C726.7 502.8 731.7 500 732.1 500C733.3 500 734.8 510.2 738.4 543C740.4 560.9 742.9 583 744.1 592.2C747.2 618.1 748.3 634 747.1 636.7C746.1 638.8 745.5 639 738.3 638.9C734 638.9 730 638.7 729.5 638.5ZM685.3 244.2C707.8 234.1 711.8 197.3 691.7 185.5C687.8 183.3 685.5 182.8 672.9 181.9C644.3 179.9 630.5 175.2 608 159.9C589.3 147.2 569.2 122.7 553.3 93.2C550.8 88.7 548.5 85 548.1 85C547 85 545 103.3 545 112.8C545 130 550.8 158.3 557.4 173.2C565.9 192.4 582.1 210.9 602 224.2C629.2 242.2 668.6 251.7 685.3 244.2Z';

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

function Tecla() {
  return (
    <div className="drop">
      <div className="key">
        <svg className="toro" viewBox="0 0 974 641" role="img" aria-label="Toro Content Factory">
          <defs>
            <linearGradient id="toro-cara" x1="0" y1="0" x2="0" y2="641" gradientUnits="userSpaceOnUse">
              <stop stopColor="#F2D69D" />
              <stop offset="1" stopColor="#D9B97A" />
            </linearGradient>
            <path id="toro-contorno" pathLength="1000" fillRule="evenodd" d={TORO_D} />
          </defs>
          <use href="#toro-contorno" fill="url(#toro-cara)" />
          <use href="#toro-contorno" className="trace" />
        </svg>
        <span className="live" aria-hidden="true" />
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
      <div className="capa rings"><i /><i /><i /></div>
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

// Título que entra letra por letra. Las palabras no se parten al hacer wrap; el lector
// de pantalla lee el texto completo (aria-label), no letra por letra.
export function Titulo({ children }) {
  const texto = String(children);
  let i = 0;
  return (
    <h1 className="titulo" aria-label={texto}>
      {texto.split(' ').map((palabra, p) => (
        <span key={p} aria-hidden="true">
          {p > 0 && ' '}
          <span className="palabra">
            {[...palabra].map((letra, l) => (
              <span key={l} className="c" style={{ '--i': i++ }}>{letra}</span>
            ))}
          </span>
        </span>
      ))}
    </h1>
  );
}

export function Subtitulo({ children }) {
  return <p className="sub rise">{children}</p>;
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
