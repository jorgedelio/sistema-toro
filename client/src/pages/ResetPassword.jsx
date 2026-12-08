import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, mensajeError } from '../api/client';
import AuthShell, {
  Logo, Subtitulo, Descripcion, AvisoError, BotonPrincipal, EnlaceAuth, CampoPasswordAuth,
} from '../components/AuthShell';

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [exito, setExito] = useState(false);
  const [tokenInvalido, setTokenInvalido] = useState(false);

  const enviar = async (e) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError('La contraseña debe tener al menos 8 caracteres.');
    if (password !== confirmar) return setError('Las contraseñas no coinciden.');
    setEnviando(true);
    try {
      await api.post('/auth/reset-password', { token, nuevaPassword: password });
      setExito(true);
    } catch (err) {
      const msg = mensajeError(err);
      if (/token inválido o expirado/i.test(msg)) setTokenInvalido(true);
      else setError(msg);
    } finally {
      setEnviando(false);
    }
  };

  if (exito) {
    return (
      <AuthShell>
        <Logo />
        <Subtitulo>Contraseña actualizada</Subtitulo>
        <Descripcion>Ya puedes iniciar sesión con tu nueva contraseña.</Descripcion>
        <BotonPrincipal to="/login">Ir al login</BotonPrincipal>
      </AuthShell>
    );
  }

  if (tokenInvalido || !token) {
    return (
      <AuthShell>
        <Logo />
        <Subtitulo>Link no válido</Subtitulo>
        <Descripcion>Este link expiró o ya fue usado. Solicita uno nuevo.</Descripcion>
        <BotonPrincipal to="/forgot-password">Solicitar nuevo link</BotonPrincipal>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <Logo />
      <Subtitulo>Nueva contraseña</Subtitulo>
      <Descripcion>Elige una contraseña segura para tu cuenta.</Descripcion>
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
        <BotonPrincipal cargando={enviando}>
          {enviando ? 'Actualizando…' : 'Actualizar contraseña'}
        </BotonPrincipal>
      </form>
      <EnlaceAuth to="/login" className="volver">← Volver al login</EnlaceAuth>
    </AuthShell>
  );
}
