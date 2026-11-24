import type { Sesion } from '../models/Usuario';
import { limpiarRut } from '../utils/validaciones';

// La sesion vive en el navegador en ambos modos (local y backend)
export const CLAVE_SESION = 'usuario';

// Se dispara cuando el backend rechaza el token
export const EVENTO_SESION = 'sesion-expirada';

// Milisegundos del campo exp del JWT (null si no se puede leer)
export const expiracionToken = (token: string): number | null => {
  try {
    const carga = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const { exp } = JSON.parse(atob(carga)) as { exp?: unknown };
    return typeof exp === 'number' ? exp * 1000 : null;
  } catch {
    return null;
  }
};

export const tokenVencido = (token: string): boolean => {
  const expira = expiracionToken(token);
  return expira === null || expira <= Date.now();
};

// Sobrevive a la recarga; con el token vencido la sesion se descarta
export const leerSesion = (): Sesion | null => {
  try {
    const dato: unknown = JSON.parse(localStorage.getItem(CLAVE_SESION) ?? 'null');
    if (!dato || typeof dato !== 'object' || typeof (dato as Sesion).emailCliente !== 'string') return null;
    const sesion = dato as Sesion;
    if (sesion.token && tokenVencido(sesion.token)) {
      localStorage.removeItem(CLAVE_SESION);
      return null;
    }
    return sesion;
  } catch {
    return null;
  }
};

export const tokenActual = (): string | undefined => leerSesion()?.token;

export const guardarSesion = (sesion: Sesion): void => {
  try {
    localStorage.setItem(CLAVE_SESION, JSON.stringify(sesion));
  } catch {
    // Sin acceso al almacenamiento
  }
};

export const borrarSesion = (): void => {
  try {
    localStorage.removeItem(CLAVE_SESION);
  } catch {
    // Sin acceso al almacenamiento
  }
};

// Quien hace la accion (trazabilidad)
export const responsableActual = (): string => {
  const sesion = leerSesion();
  if (!sesion) return 'Sistema';
  return `${sesion.nombre} ${sesion.apellido}`.trim() || sesion.emailCliente;
};

// idEmpleado del backend: RUT sin DV de la sesion
export const idEmpleadoActual = (): number | null => {
  const rut = limpiarRut(leerSesion()?.rutUsuario ?? '');
  return Number(rut.slice(0, -1)) || null;
};
