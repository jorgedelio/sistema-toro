import { createContext, useContext, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import { useAuth } from './AuthContext';

// Selector global Empresa/Consolidado: empresaId=null → vista consolidada
const EmpresaContext = createContext(null);

export function EmpresaProvider({ children }) {
  const { usuario } = useAuth();
  const [empresaId, setEmpresaId] = useState(() => {
    const guardada = localStorage.getItem('empresaId');
    return guardada ? Number(guardada) : null;
  });

  const { data: empresas = [] } = useQuery({
    queryKey: ['empresas'],
    queryFn: () => api.get('/empresas').then((r) => r.data),
    enabled: !!usuario,
  });

  const cambiar = (id) => {
    setEmpresaId(id);
    if (id) localStorage.setItem('empresaId', id);
    else localStorage.removeItem('empresaId');
  };

  const empresaActual = empresas.find((e) => e.id === empresaId) || null;
  // Parámetro listo para queries: {empresaId} o {} para consolidado
  const filtro = empresaId ? { empresaId } : {};

  return (
    <EmpresaContext.Provider value={{ empresaId, empresaActual, empresas, cambiar, filtro }}>
      {children}
    </EmpresaContext.Provider>
  );
}

export const useEmpresa = () => useContext(EmpresaContext);
