import { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../api/client';
import { limpiarFiltrosPersistidos } from '../hooks/usePersistedState';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [cargando, setCargando] = useState(true);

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
    if (res.data.usuario.temaOscuro !== undefined) {
      localStorage.setItem('tema', res.data.usuario.temaOscuro ? 'oscuro' : 'claro');
      document.documentElement.classList.toggle('dark', res.data.usuario.temaOscuro);
    }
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

  return (
    <AuthContext.Provider value={{ usuario, cargando, login, logout, puedeEditar, esAdmin }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
