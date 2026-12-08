import { useState, useEffect } from 'react';

// Estado persistido durante la sesión activa (sessionStorage). Se usa para que los
// filtros de cada módulo sobrevivan a la navegación entre pestañas. Al cerrar sesión
// se limpian con limpiarFiltrosPersistidos().
const PREFIJO = 'filtro:';

const leer = (clave, inicial) => {
  try {
    const v = sessionStorage.getItem(PREFIJO + clave);
    return v === null ? inicial : JSON.parse(v);
  } catch {
    return inicial;
  }
};

export function usePersistedState(clave, inicial) {
  const [valor, setValor] = useState(() => leer(clave, inicial));
  useEffect(() => {
    try { sessionStorage.setItem(PREFIJO + clave, JSON.stringify(valor)); } catch { /* ignore */ }
  }, [clave, valor]);
  return [valor, setValor];
}

// Limpia todos los filtros persistidos (al cerrar sesión)
export function limpiarFiltrosPersistidos() {
  try {
    Object.keys(sessionStorage)
      .filter((k) => k.startsWith(PREFIJO))
      .forEach((k) => sessionStorage.removeItem(k));
    localStorage.removeItem('dashboard-filtros');
  } catch { /* ignore */ }
}
