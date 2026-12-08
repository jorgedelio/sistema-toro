import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';

// Descarga el logo de una plantilla (proxy autenticado) como object URL.
// `version` permite invalidar la caché tras subir/quitar el logo.
export function usePlantillaLogo(plantillaId, tieneLogo, version = 0) {
  const { data: logo = null } = useQuery({
    queryKey: ['plantilla-logo', plantillaId, version],
    enabled: !!plantillaId && !!tieneLogo,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      try {
        const res = await api.get(`/plantillas/${plantillaId}/logo`, { responseType: 'blob' });
        return URL.createObjectURL(res.data);
      } catch {
        return null;
      }
    },
  });
  return logo;
}
