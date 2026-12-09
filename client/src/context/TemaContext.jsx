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

  // Fija el tema sin guardarlo en el perfil (p. ej. el que trae el usuario al iniciar
  // sesión): pasa por el contexto para que logo, sidebar y botón queden en sincronía.
  const fijar = (valor) => setOscuro(!!valor);

  return <TemaContext.Provider value={{ oscuro, alternar, fijar }}>{children}</TemaContext.Provider>;
}

export const useTema = () => useContext(TemaContext);
