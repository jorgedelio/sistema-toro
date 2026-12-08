import { useQuery } from '@tanstack/react-query';
import axios from 'axios';

// Endpoint público (sin token): el login lo usa antes de autenticar.
const base = import.meta.env.VITE_API_URL || '/api';

export function useLogos() {
  const { data } = useQuery({
    queryKey: ['logos'],
    queryFn: () => axios.get(`${base}/auth/logos`).then((r) => r.data),
    staleTime: 5 * 60 * 1000,
  });
  return { logoOscuro: data?.logoOscuro || null, logoClaro: data?.logoClaro || null };
}
