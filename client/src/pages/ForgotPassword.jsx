import { useState } from 'react';
import { api, mensajeError } from '../api/client';
import AuthShell, {
  Logo, Subtitulo, Descripcion, AvisoError, BotonPrincipal, EnlaceAuth, CampoAuth,
} from '../components/AuthShell';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);

  const enviar = async (e) => {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      await api.post('/auth/forgot-password', { email });
      setEnviado(true);
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setEnviando(false);
    }
  };

  if (enviado) {
    return (
      <AuthShell>
        <Logo />
        <Subtitulo>Correo enviado</Subtitulo>
        <Descripcion>
          Si tu correo tiene una cuenta registrada, recibirás las instrucciones en breve. Revisa también tu carpeta de spam.
        </Descripcion>
        <BotonPrincipal to="/login">Volver al login</BotonPrincipal>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <Logo />
      <Subtitulo>Recuperar contraseña</Subtitulo>
      <Descripcion>Ingresa tu correo y te enviaremos instrucciones para restablecer tu contraseña.</Descripcion>
      <AvisoError error={error} />
      <form onSubmit={enviar} className="bloque-campos">
        <CampoAuth
          label="Correo electrónico"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoFocus
        />
        <BotonPrincipal cargando={enviando}>
          {enviando ? 'Enviando…' : 'Enviar instrucciones'}
        </BotonPrincipal>
      </form>
      <EnlaceAuth to="/login" className="volver">← Volver al login</EnlaceAuth>
    </AuthShell>
  );
}
