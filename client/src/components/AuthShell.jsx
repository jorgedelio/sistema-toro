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
    <div className="min-h-screen flex items-center justify-center p-4 bg-white dark:bg-black">
      <button
        onClick={alternar}
        className="absolute top-4 right-4 grid place-items-center w-9 h-9 rounded-lg border border-neutral-200 dark:border-neutral-700 hover:border-delio-naranja text-neutral-600 dark:text-neutral-300 transition"
        title={oscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
        aria-label={oscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
      >
        {oscuro ? <IconoSol /> : <IconoLuna />}
      </button>
      <div className="w-full max-w-sm">
        {logo ? (
          <img src={logo} alt="Logo" className="h-[74px] w-full max-w-full object-contain mx-auto mb-8" />
        ) : (
          <h1 className="text-delio-naranja mb-8 !text-[2.6rem] text-center">Delio</h1>
        )}
        {children}
      </div>
    </div>
  );
}

// Botón con el gradiente naranja del login (reutilizado en las pantallas de auth).
export function BotonNaranja({ children, ...props }) {
  return (
    <button
      className="w-full py-2.5 rounded-[14px] text-white font-bold transition hover:brightness-105 hover:-translate-y-px active:translate-y-0 disabled:opacity-50 disabled:hover:translate-y-0"
      style={{ backgroundImage: 'linear-gradient(90deg, #f97316, #ea580c)', boxShadow: '0 4px 20px rgba(249,115,22,0.4)' }}
      {...props}
    >
      {children}
    </button>
  );
}
