import { useState } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { api, mensajeError } from '../api/client';
import { ErrorAviso } from '../components/ui/Basicos';
import AuthShell, { BotonNaranja } from '../components/AuthShell';
import CampoPassword from '../components/ui/CampoPassword';

export default function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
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
        <div className="text-center">
          <div className="text-5xl mb-3">✅</div>
          <h1 className="!text-2xl mb-2">Contraseña actualizada</h1>
          <p className="text-sm text-neutral-500 mb-6">Ya puedes iniciar sesión con tu nueva contraseña.</p>
          <BotonNaranja type="button" onClick={() => navigate('/login')}>Ir al login</BotonNaranja>
        </div>
      </AuthShell>
    );
  }

  if (tokenInvalido || !token) {
    return (
      <AuthShell>
        <div className="text-center">
          <div className="text-5xl mb-3">⚠️</div>
          <h1 className="!text-2xl mb-2">Link no válido</h1>
          <p className="text-sm text-neutral-500 mb-6">Este link expiró o ya fue usado. Solicita uno nuevo.</p>
          <Link to="/forgot-password"><BotonNaranja type="button">Solicitar nuevo link</BotonNaranja></Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <h1 className="!text-2xl mb-1 text-center">Nueva contraseña</h1>
      <p className="text-sm text-neutral-500 mb-5 text-center">Elige una contraseña segura para tu cuenta.</p>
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
          {enviando ? 'Actualizando…' : 'Actualizar contraseña'}
        </BotonNaranja>
      </form>
      <div className="text-center mt-4">
        <Link to="/login" className="text-sm text-toro-naranja-hondo dark:text-toro-naranja-claro no-underline hover:underline">← Volver al login</Link>
      </div>
    </AuthShell>
  );
}
