import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AxiosError, type AxiosAdapter, type AxiosResponse } from 'axios';
import apiClient from './cliente';
import { CLAVE_SESION, EVENTO_SESION } from '../services/sesion';

// Sin red: el adaptador responde con el codigo indicado y devuelve las cabeceras enviadas.
// Un adaptador propio debe rechazar los 4xx/5xx (axios solo lo hace en los suyos)
const responder = (status: number): AxiosAdapter => async (config) => {
  const respuesta: AxiosResponse = {
    data: { authorization: config.headers.Authorization ?? null },
    status,
    statusText: '',
    headers: {},
    config
  };
  if (status >= 400) {
    throw new AxiosError(`Request failed with status code ${status}`, AxiosError.ERR_BAD_REQUEST, config, null, respuesta);
  }
  return respuesta;
};

const TOKEN = ['e30', btoa(JSON.stringify({ exp: 4102444800 })), 'firma'].join('.');
const SESION = { rutUsuario: '12.345.678-5', emailCliente: 'camila@correo.cl', rol: 'CLIENTE', nombre: 'Camila', apellido: 'Rojas', telefono: null, token: TOKEN };

beforeEach(() => {
  localStorage.clear();
});

describe('Axios con JWT', () => {
  it('con sesión, cada petición lleva Authorization: Bearer', async () => {
    localStorage.setItem(CLAVE_SESION, JSON.stringify(SESION));
    const { data } = await apiClient.get('/pedidos/cliente/12345678-5', { adapter: responder(200) });
    expect(data.authorization).toBe(`Bearer ${TOKEN}`);
  });

  it('sin sesión la petición sale sin token', async () => {
    const { data } = await apiClient.get('/productos', { adapter: responder(200) });
    expect(data.authorization).toBeNull();
  });

  it('un 401 con token cierra la sesión y avisa a la app', async () => {
    localStorage.setItem(CLAVE_SESION, JSON.stringify(SESION));
    const aviso = vi.fn();
    window.addEventListener(EVENTO_SESION, aviso);

    await expect(apiClient.get('/usuarios', { adapter: responder(401) })).rejects.toThrow();

    expect(localStorage.getItem(CLAVE_SESION)).toBeNull();
    expect(aviso).toHaveBeenCalledTimes(1);
    window.removeEventListener(EVENTO_SESION, aviso);
  });

  it('un 403 (sin permiso) no cierra la sesión', async () => {
    localStorage.setItem(CLAVE_SESION, JSON.stringify(SESION));
    await expect(apiClient.post('/productos', {}, { adapter: responder(403) })).rejects.toThrow();
    expect(localStorage.getItem(CLAVE_SESION)).not.toBeNull();
  });

  it('la clave mala en el login (401) no cierra la sesión', async () => {
    localStorage.setItem(CLAVE_SESION, JSON.stringify(SESION));
    await expect(apiClient.post('/usuarios/login', {}, { adapter: responder(401) })).rejects.toThrow();
    expect(localStorage.getItem(CLAVE_SESION)).not.toBeNull();
  });
});
