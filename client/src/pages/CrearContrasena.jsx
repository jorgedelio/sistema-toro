import { useState } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { api, mensajeError } from '../api/client';
import { ErrorAviso } from '../components/ui/Basicos';
import AuthShell, { BotonNaranja } from '../components/AuthShell';
import CampoPassword from '../components/ui/CampoPassword';

// Activación de cuenta / creación de contraseña por invitación o reinicio de admin.
export default function CrearContrasena() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [tokenInvalido, setTokenInvalido] = useState(false);

  const enviar = async (e) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError('La contraseña debe tener al menos 8 caracteres.');
    if (password !== confirmar) return setError('Las contraseñas no coinciden.');
    setEnviando(true);
    try {
      await api.post('/auth/activar-cuenta', { token, password });
      navigate('/login?activada=1');
    } catch (err) {
      const msg = mensajeError(err);
      if (/token inválido o expirado/i.test(msg)) setTokenInvalido(true);
      else setError(msg);
    } finally {
      setEnviando(false);
    }
  };

  if (tokenInvalido || !token) {
    return (
      <AuthShell>
        <div className="text-center">
          <div className="text-5xl mb-3">⚠️</div>
          <h1 className="!text-2xl mb-2">Enlace no válido</h1>
          <p className="text-sm text-neutral-500 mb-6">
            Este enlace de activación expiró o ya fue usado. Escríbele al administrador para que te envíe uno nuevo.
          </p>
          <a href="mailto:hola@torocontentfactory.com"><BotonNaranja type="button">Contactar al administrador</BotonNaranja></a>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <h1 className="!text-2xl mb-1 text-center">Crea tu contraseña</h1>
      <p className="text-sm text-neutral-500 mb-5 text-center">Elige una contraseña segura para activar tu cuenta.</p>
      <ErrorAviso error={error} />
      <form onSubmit={enviar} className="space-y-4">
        <div>
          <label className="etiqueta">Nueva contraseña</label>
          <CampoPassword valor={password} onChange={(e) => setPassword(e.target.value)} placeholder="Mínimo 8 caracteres" autoFocus />
        </div>
        <div>
          <label className="etiqueta">Confirmar contraseña</label>
          <CampoPassword valor={confirmar} onChange={(e) => setConfirmar(e.target.value)} placeholder="Repite la contraseña" />
        </div>
        <BotonNaranja disabled={enviando}>
          {enviando ? 'Activando…' : 'Activar cuenta'}
        </BotonNaranja>
      </form>
      <div className="text-center mt-4">
        <Link to="/login" className="text-sm text-toro-naranja-hondo dark:text-toro-naranja-claro no-underline hover:underline">← Volver al login</Link>
      </div>
    </AuthShell>
  );
}
