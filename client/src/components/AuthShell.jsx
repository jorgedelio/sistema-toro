import { useTema } from '../context/TemaContext';
import { useLogos } from '../hooks/useLogos';
import { IconoSol, IconoLuna } from './ui/IconosTema';

// Marco visual compartido por las pantallas de autenticación (login, recuperar y
// restablecer contraseña): logo centrado, toggle de tema y mismo fondo.
export default function AuthShell({ children }) {
  const { oscuro, alternar } = useTema();
  const { logoOscuro, logoClaro } = useLogos();
  const logo = oscuro ? (logoOscuro || logoClaro) : (logoClaro || logoOscuro);

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-white dark:bg-neutral-950">
      <button
        onClick={alternar}
        className="absolute top-4 right-4 grid place-items-center w-9 h-9 rounded-lg border border-neutral-200 dark:border-neutral-700 hover:border-toro-naranja text-neutral-600 dark:text-neutral-300 transition"
        title={oscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
        aria-label={oscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
      >
        {oscuro ? <IconoSol /> : <IconoLuna />}
      </button>
      <div className="w-full max-w-sm">
        {logo ? (
          <img src={logo} alt="Logo" className="h-[74px] w-full max-w-full object-contain mx-auto mb-8" />
        ) : (
          <h1 className="text-toro-vino dark:text-toro-crema mb-8 !text-[2.6rem] text-center">Sistema Toro</h1>
        )}
        {children}
      </div>
    </div>
  );
}

// Botón naranja Toro de las pantallas de auth (mismo degradado que `.boton`).
export function BotonNaranja({ children, ...props }) {
  return (
    <button
      className="w-full py-2.5 rounded-[14px] text-white font-bold transition hover:brightness-105 hover:-translate-y-px active:translate-y-0 disabled:opacity-50 disabled:hover:translate-y-0"
      style={{ backgroundImage: 'var(--accent-grad)', boxShadow: '0 4px 20px rgba(200,77,25,0.35)' }}
      {...props}
    >
      {children}
    </button>
  );
}
