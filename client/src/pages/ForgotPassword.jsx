import { useState } from 'react';
import { api, mensajeError } from '../api/client';
import AuthShell, {
  Titulo, Subtitulo, IconoEstado, AvisoError, BotonPrincipal, EnlaceAuth, CampoAuth,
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
      <AuthShell centrado>
        <IconoEstado nombre="mail" />
        <Titulo>Correo enviado</Titulo>
        <Subtitulo>
          Si tu correo tiene una cuenta registrada, recibirás las instrucciones en breve. Revisa también tu carpeta de spam.
        </Subtitulo>
        <BotonPrincipal to="/login">Volver al login</BotonPrincipal>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <Titulo>Recuperar contraseña</Titulo>
      <Subtitulo>Ingresa tu correo y te enviaremos instrucciones para restablecer tu contraseña.</Subtitulo>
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
        <BotonPrincipal disabled={enviando}>
          {enviando ? 'Enviando…' : 'Enviar instrucciones'}
        </BotonPrincipal>
      </form>
      <EnlaceAuth to="/login" className="volver">← Volver al login</EnlaceAuth>
    </AuthShell>
  );
}
