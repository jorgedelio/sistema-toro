import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';

// Descarga la foto de perfil (proxy autenticado) y la expone como object URL.
// Devuelve null si el usuario no tiene foto (404) → el avatar usa las iniciales.
export function useFotoPerfil(usuarioId) {
  const { data: foto = null } = useQuery({
    queryKey: ['foto-perfil', usuarioId],
    enabled: !!usuarioId,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      try {
        const res = await api.get(`/usuarios/${usuarioId}/foto`, { responseType: 'blob' });
        return URL.createObjectURL(res.data);
      } catch {
        return null;
      }
    },
  });
  return foto;
}
