import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTema } from '../context/TemaContext';
import { mensajeError } from '../api/client';
import { useLogos } from '../hooks/useLogos';
import { ErrorAviso } from '../components/ui/Basicos';
import { IconoSol, IconoLuna } from '../components/ui/IconosTema';
import CampoPassword from '../components/ui/CampoPassword';

export default function Login() {
  const { login } = useAuth();
  const { oscuro, alternar } = useTema();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const cuentaActivada = searchParams.get('activada') === '1';
  // Logo según el tema activo, con respaldo a la otra versión y al texto
  const { logoOscuro, logoClaro } = useLogos();
  const logo = oscuro ? (logoOscuro || logoClaro) : (logoClaro || logoOscuro);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);

  const enviar = async (e) => {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setEnviando(false);
    }
  };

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
        {cuentaActivada && (
          <div className="mb-4 text-sm rounded-lg px-3 py-2 bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300">
            Cuenta activada. Ya puedes iniciar sesión.
          </div>
        )}
        <ErrorAviso error={error} />
        <form onSubmit={enviar} className="space-y-4">
          <div>
            <label className="etiqueta">Correo electrónico</label>
            <input type="email" className="campo" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
          </div>
          <div>
            <label className="etiqueta">Contraseña</label>
            <CampoPassword valor={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <button
            className="w-full py-2.5 rounded-[14px] text-white font-bold transition hover:brightness-105 hover:-translate-y-px active:translate-y-0 disabled:opacity-50 disabled:hover:translate-y-0"
            style={{ backgroundImage: 'var(--accent-grad)', boxShadow: '0 4px 20px rgba(200,77,25,0.35)' }}
            disabled={enviando}
          >
            {enviando ? 'Entrando…' : 'Entrar'}
          </button>
        </form>
        <div className="text-center mt-4">
          <button
            type="button"
            onClick={() => navigate('/forgot-password')}
            className="text-sm text-toro-naranja-hondo dark:text-toro-naranja-claro no-underline hover:underline"
          >
            ¿Olvidaste tu contraseña?
          </button>
        </div>
      </div>
    </div>
  );
}
