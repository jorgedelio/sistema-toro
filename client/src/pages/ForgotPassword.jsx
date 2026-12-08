import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, mensajeError } from '../api/client';
import { ErrorAviso } from '../components/ui/Basicos';
import AuthShell, { BotonNaranja } from '../components/AuthShell';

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
        <div className="text-center">
          <div className="text-5xl mb-3">📧</div>
          <h1 className="!text-2xl mb-2">Correo enviado</h1>
          <p className="text-sm text-neutral-500 mb-6">
            Si tu correo tiene una cuenta registrada, recibirás las instrucciones en breve. Revisa también tu carpeta de spam.
          </p>
          <Link to="/login"><BotonNaranja type="button">Volver al login</BotonNaranja></Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <h1 className="!text-2xl mb-1 text-center">Recuperar contraseña</h1>
      <p className="text-sm text-neutral-500 mb-5 text-center">
        Ingresa tu correo y te enviaremos instrucciones para restablecer tu contraseña.
      </p>
      <ErrorAviso error={error} />
      <form onSubmit={enviar} className="space-y-4">
        <div>
          <label className="etiqueta">Correo electrónico</label>
          <input type="email" className="campo" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        </div>
        <BotonNaranja disabled={enviando}>
          {enviando ? 'Enviando…' : 'Enviar instrucciones'}
        </BotonNaranja>
      </form>
      <div className="text-center mt-4">
        <Link to="/login" className="text-sm text-toro-naranja-hondo dark:text-toro-naranja-claro no-underline hover:underline">← Volver al login</Link>
      </div>
    </AuthShell>
  );
}
