import { createContext, useContext, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLogos } from '../hooks/useLogos';
import './auth.css';

// Marco compartido por las pantallas de autenticación (login, recuperar, restablecer y
// crear contraseña). Base visual: "pro-sign-in-animation" de 21st.dev, con la paleta y
// la tipografía de Toro (ver auth.css). El portal animado vive aquí; cada pantalla pone
// solo su formulario dentro de la columna central.
//
// Fondo vino fijo: no sigue el tema claro/oscuro del sistema (por eso no hay toggle).

const RADIOS = [300, 372, 452, 542, 644, 758, 884, 1000];

// El botón principal enciende el portal (`is-hovering`) sin que cada pantalla cablee nada.
const HoverPortal = createContext(() => {});

function Icono({ nombre, className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <use href={`#toro-${nombre}`} />
    </svg>
  );
}

function Simbolos() {
  const trazo = { fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round', strokeWidth: 1.5 };
  return (
    <svg className="toro-defs" aria-hidden="true">
      <symbol id="toro-mail" viewBox="0 0 24 24">
        <g {...trazo}>
          <path d="M10 20H14C17.7712 20 19.6569 20 20.8284 18.8284C22 17.6569 22 15.7712 22 12C22 8.22876 22 6.34315 20.8284 5.17157C19.6569 4 17.7712 4 14 4H10C6.22876 4 4.34315 4 3.17157 5.17157C2 6.34315 2 8.22876 2 12C2 15.7712 2 17.6569 3.17157 18.8284C4.34315 20 6.22876 20 10 20Z" />
          <path d="M6 8L8.1589 9.79908C9.99553 11.3296 10.9139 12.0949 12 12.0949C13.0861 12.0949 14.0045 11.3296 15.8411 9.79908L18 8" />
        </g>
      </symbol>
      <symbol id="toro-lock" viewBox="0 0 24 24">
        <g {...trazo}>
          <path d="M8 22H16C18.8284 22 20.2426 22 21.1213 21.1213C22 20.2426 22 18.8284 22 16C22 13.1716 22 11.7574 21.1213 10.8787C20.2426 10 18.8284 10 16 10H8C5.17157 10 3.75736 10 2.87868 10.8787C2 11.7574 2 13.1716 2 16C2 18.8284 2 20.2426 2.87868 21.1213C3.75736 22 5.17157 22 8 22Z" />
          <path d="M12 14V18M6 10V8C6 4.68629 8.68629 2 12 2C15.3137 2 18 4.68629 18 8V10" />
        </g>
      </symbol>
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
      <symbol id="toro-arrow" viewBox="0 0 24 24">
        <path {...trazo} d="M4 12H20M14 18L20 12L14 6" />
      </symbol>
      <symbol id="toro-check" viewBox="0 0 24 24">
        <path {...trazo} strokeWidth={2} d="M5 12.5l4.5 4.5L19 7.5" />
      </symbol>
      <symbol id="toro-alert" viewBox="0 0 24 24">
        <g {...trazo} strokeWidth={2}>
          <path d="M12 8v5" />
          <path d="M12 16.5v.01" />
          <path d="M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z" />
        </g>
      </symbol>
    </svg>
  );
}

function Portal() {
  return (
    <>
      <div className="glow" aria-hidden="true" />
      <svg className="rings" viewBox="0 0 2000 2000" aria-hidden="true">
        <defs>
          <linearGradient id="toro-arc-gradient" gradientUnits="userSpaceOnUse" x1="300" y1="300" x2="1700" y2="1700">
            <stop stopColor="#C84D19" />
            <stop offset=".55" stopColor="#F2D69D" />
            <stop offset="1" stopColor="#947C22" />
          </linearGradient>
        </defs>
        <circle className="wave" cx="1000" cy="1000" r="300" />
        <circle className="wave wave-b" cx="1000" cy="1000" r="300" />
        {RADIOS.map((r, i) => {
          const largo = 9 + (i % 3) * 5;
          return (
            <g key={r}>
              <circle className="base" cx="1000" cy="1000" r={r} />
              <circle
                className={`arc ${i % 2 ? 'reverse' : ''}`}
                cx="1000"
                cy="1000"
                r={r}
                pathLength="100"
                strokeDasharray={`${largo} ${100 - largo}`}
                style={{ '--duration': `${38 + i * 12}s`, animationDelay: `${-i * 7.3}s` }}
              />
            </g>
          );
        })}
      </svg>
    </>
  );
}

// `centrado`: pantallas de estado (correo enviado, enlace no válido…), todo al centro.
export default function AuthShell({ children, centrado = false }) {
  const raiz = useRef(null);
  const [hover, setHover] = useState(false);
  // El fondo es siempre vino: solo sirve la versión del logo para fondo oscuro.
  // Sin ella va el wordmark TORO (la versión clara se perdería sobre vino).
  const { logoOscuro } = useLogos();

  // Parallax suave con el puntero (lerp 0.05, ±14px x, ±10px y) vía --tx/--ty.
  useEffect(() => {
    const el = raiz.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame;
    let px = 0, py = 0, objX = 0, objY = 0;
    const mover = (e) => {
      objX = (e.clientX / window.innerWidth) * 2 - 1;
      objY = (e.clientY / window.innerHeight) * 2 - 1;
    };
    const animar = () => {
      px += (objX - px) * 0.05;
      py += (objY - py) * 0.05;
      el.style.setProperty('--tx', `${px * -14}px`);
      el.style.setProperty('--ty', `${py * -10}px`);
      frame = requestAnimationFrame(animar);
    };
    window.addEventListener('pointermove', mover);
    frame = requestAnimationFrame(animar);
    return () => {
      window.removeEventListener('pointermove', mover);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div ref={raiz} className={`toro-auth ${hover ? 'is-hovering' : ''}`}>
      <Simbolos />
      <Portal />
      <header className="top">
        {logoOscuro ? (
          <img className="logo-img" src={logoOscuro} alt="Toro Content Factory" />
        ) : (
          <span className="wordmark" role="img" aria-label="Toro Content Factory">Toro</span>
        )}
      </header>
      <HoverPortal.Provider value={setHover}>
        <main className={`col ${centrado ? 'centrado' : ''}`}>{children}</main>
      </HoverPortal.Provider>
      <footer className="foot">
        <span>Toro Content Factory</span>
        <span>{new Date().getFullYear()}</span>
      </footer>
    </div>
  );
}

// ── Piezas de las pantallas ─────────────────────────────────────────────────

export function Titulo({ children }) {
  return <h1 className="titulo rise">{children}</h1>;
}

export function Subtitulo({ children }) {
  return <p className="sub rise">{children}</p>;
}

export function IconoEstado({ nombre }) {
  return (
    <div className="estado-icono rise">
      <Icono nombre={nombre} />
    </div>
  );
}

// Errores del server o de validación. role="alert" para que el lector de pantalla lo anuncie.
export function AvisoError({ error }) {
  if (!error) return null;
  return <div className="aviso aviso-error rise" role="alert">{error}</div>;
}

export function AvisoExito({ children }) {
  return <div className="aviso aviso-exito rise" role="status">{children}</div>;
}

// Botón (o enlace con look de botón) que enciende el portal al pasar el puntero.
// `to` → <Link> del router; `href` → <a>; si no, <button>.
export function BotonPrincipal({ children, to, href, flecha = true, ...props }) {
  const setHover = useContext(HoverPortal);
  const comunes = {
    className: 'primario rise',
    onPointerEnter: () => setHover(true),
    onPointerLeave: () => setHover(false),
  };
  // Al desmontarse (p. ej. cambio de pantalla) el portal no queda encendido.
  useEffect(() => () => setHover(false), [setHover]);
  const contenido = (
    <>
      {children}
      {flecha && <Icono nombre="arrow" />}
    </>
  );
  if (to) return <Link to={to} {...comunes} {...props}>{contenido}</Link>;
  if (href) return <a href={href} {...comunes} {...props}>{contenido}</a>;
  return <button {...comunes} {...props}>{contenido}</button>;
}

export function EnlaceAuth({ to, children, className = '' }) {
  return <Link to={to} className={`enlace rise ${className}`}>{children}</Link>;
}

// Campo con <label> asociado e ícono a la izquierda.
export function CampoAuth({ label, icono = 'mail', ...inputProps }) {
  const id = useId();
  return (
    <div className="campo-auth rise">
      <label htmlFor={id}>{label}</label>
      <div className="caja">
        <Icono nombre={icono} className="ic" />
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
        <Icono nombre="lock" className="ic" />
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
          <Icono nombre={ver ? 'eye-off' : 'eye'} />
        </button>
      </div>
    </div>
  );
}
