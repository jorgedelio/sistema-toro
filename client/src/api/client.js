import axios from 'axios';

// En desarrollo usa el proxy de Vite (/api → localhost:4000);
// en producción, la URL de la API se inyecta vía VITE_API_URL (.env.production)
export const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || '/api' });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && !err.config.url.includes('/auth/login')) {
      localStorage.removeItem('token');
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

export const mensajeError = (err) =>
  err.response?.data?.error || err.message || 'Ocurrió un error inesperado';
