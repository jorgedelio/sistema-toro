import { useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { api, mensajeError } from '../api/client';
import AuthShell, {
  Titulo, Subtitulo, IconoEstado, AvisoError, BotonPrincipal, EnlaceAuth, CampoPasswordAuth,
} from '../components/AuthShell';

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
      <AuthShell centrado>
        <IconoEstado nombre="alert" />
        <Titulo>Enlace no válido</Titulo>
        <Subtitulo>
          Este enlace de activación expiró o ya fue usado. Escríbele al administrador para que te envíe uno nuevo.
        </Subtitulo>
        <BotonPrincipal href="mailto:hola@torocontentfactory.com">Contactar al administrador</BotonPrincipal>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <Titulo>Crea tu contraseña</Titulo>
      <Subtitulo>Elige una contraseña segura para activar tu cuenta.</Subtitulo>
      <AvisoError error={error} />
      <form onSubmit={enviar} className="bloque-campos">
        <CampoPasswordAuth
          label="Nueva contraseña"
          autoComplete="new-password"
          valor={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Mínimo 8 caracteres"
          autoFocus
        />
        <CampoPasswordAuth
          label="Confirmar contraseña"
          autoComplete="new-password"
          valor={confirmar}
          onChange={(e) => setConfirmar(e.target.value)}
          placeholder="Repite la contraseña"
        />
        <BotonPrincipal disabled={enviando}>
          {enviando ? 'Activando…' : 'Activar cuenta'}
        </BotonPrincipal>
      </form>
      <EnlaceAuth to="/login" className="volver">← Volver al login</EnlaceAuth>
    </AuthShell>
  );
}
