import axios from 'axios';
import { borrarSesion, EVENTO_SESION, tokenActual } from '../services/sesion';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:9000';

// Por defecto usa el backend; VITE_USAR_API=false usa localStorage
export const USAR_API = import.meta.env.VITE_USAR_API !== 'false';


// Todas las rutas que pasan por el gateway
export const apiClient = axios.create({
  baseURL: `${API_BASE_URL}/api/v1`,
  headers: { 'Content-Type': 'application/json' }
});

// Cada peticion lleva el token de la sesion (si no trae uno propio)
apiClient.interceptors.request.use((config) => {
  const token = tokenActual();
  if (token && !config.headers.Authorization) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// 401 con token = sesion vencida o invalida. El login responde 401 por clave mala: no cuenta
apiClient.interceptors.response.use(undefined, (error: unknown) => {
  if (axios.isAxiosError(error) && error.response?.status === 401
    && error.config?.headers?.Authorization && !error.config.url?.endsWith('/usuarios/login')) {
    borrarSesion();
    window.dispatchEvent(new Event(EVENTO_SESION));
  }
  return Promise.reject(error);
});

export default apiClient;
