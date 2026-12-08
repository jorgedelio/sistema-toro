import { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../api/client';

const TemaContext = createContext(null);

export function TemaProvider({ children }) {
  const [oscuro, setOscuro] = useState(() => localStorage.getItem('tema') !== 'claro');

  useEffect(() => {
    document.documentElement.classList.toggle('dark', oscuro);
    localStorage.setItem('tema', oscuro ? 'oscuro' : 'claro');
  }, [oscuro]);

  const alternar = () => {
    const nuevo = !oscuro;
    setOscuro(nuevo);
    // Persistir también en el perfil del usuario (si hay sesión)
    if (localStorage.getItem('token')) {
      api.put('/auth/tema', { temaOscuro: nuevo }).catch(() => {});
    }
  };

  return <TemaContext.Provider value={{ oscuro, alternar }}>{children}</TemaContext.Provider>;
}

export const useTema = () => useContext(TemaContext);
