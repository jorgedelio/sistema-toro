import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { mensajeError } from '../api/client';
import AuthShell, {
  Titulo, Subtitulo, AvisoError, AvisoExito, BotonPrincipal, EnlaceAuth, CampoAuth, CampoPasswordAuth,
} from '../components/AuthShell';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const cuentaActivada = searchParams.get('activada') === '1';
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
    <AuthShell>
      <Titulo>Bienvenido</Titulo>
      <Subtitulo>Entra a la fábrica.</Subtitulo>
      {cuentaActivada && <AvisoExito>Cuenta activada. Ya puedes iniciar sesión.</AvisoExito>}
      <AvisoError error={error} />
      <form onSubmit={enviar} className="bloque-campos">
        <CampoAuth
          label="Correo electrónico"
          icono="mail"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoFocus
        />
        <CampoPasswordAuth
          label="Contraseña"
          autoComplete="current-password"
          valor={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <EnlaceAuth to="/forgot-password" className="forgot">¿Olvidaste tu contraseña?</EnlaceAuth>
        <BotonPrincipal disabled={enviando}>
          {enviando ? 'Entrando…' : 'Entrar'}
        </BotonPrincipal>
      </form>
    </AuthShell>
  );
}
