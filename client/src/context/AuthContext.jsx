import { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../api/client';
import { limpiarFiltrosPersistidos } from '../hooks/usePersistedState';
import { useTema } from './TemaContext';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [cargando, setCargando] = useState(true);
  const { fijar: fijarTema } = useTema();

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) { setCargando(false); return; }
    api.get('/auth/yo')
      .then((res) => setUsuario(res.data))
      .catch(() => localStorage.removeItem('token'))
      .finally(() => setCargando(false));
  }, []);

  const login = async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    localStorage.setItem('token', res.data.token);
    setUsuario(res.data.usuario);
    // TemaContext aplica la clase y lo guarda en localStorage
    if (res.data.usuario.temaOscuro !== undefined) fijarTema(res.data.usuario.temaOscuro);
    return res.data.usuario;
  };

  const logout = () => {
    // Registrar el cierre de sesión en el log (best-effort, antes de descartar el token)
    api.post('/auth/logout').catch(() => {});
    localStorage.removeItem('token');
    limpiarFiltrosPersistidos();
    setUsuario(null);
  };

  const puedeEditar = usuario && usuario.rol !== 'LECTOR';
  const esAdmin = usuario?.rol === 'ADMIN';
  // Capacidades de acción (crear, clientes, cobrar, pagar, ciclo, aprobar,
  // config). La UI solo oculta; el server rechaza igual.
  const puede = (capacidad) => !!usuario && (esAdmin || (usuario.capacidades || []).includes(capacidad));

  return (
    <AuthContext.Provider value={{ usuario, cargando, login, logout, puedeEditar, esAdmin, puede }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
