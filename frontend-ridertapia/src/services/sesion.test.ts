import { beforeEach, describe, expect, it } from 'vitest';
import { CLAVE_SESION, expiracionToken, leerSesion, tokenActual } from './sesion';

// JWT de prueba: solo importa el campo exp (segundos)
const tokenQueVence = (exp: number): string => ['e30', btoa(JSON.stringify({ exp })), 'firma'].join('.');
const BASE = { rutUsuario: '12.345.678-5', emailCliente: 'camila@correo.cl', rol: 'CLIENTE', nombre: 'Camila', apellido: 'Rojas', telefono: null };
const ahoraEnSegundos = () => Math.floor(Date.now() / 1000);

beforeEach(() => {
  localStorage.clear();
});

describe('Sesión con token (persistencia tras recargar)', () => {
  it('la sesión con token vigente se mantiene al recargar', () => {
    const token = tokenQueVence(ahoraEnSegundos() + 3600);
    localStorage.setItem(CLAVE_SESION, JSON.stringify({ ...BASE, token }));
    expect(leerSesion()).toMatchObject({ emailCliente: 'camila@correo.cl', token });
    expect(tokenActual()).toBe(token);
  });

  it('con el token vencido la sesión se descarta y se borra', () => {
    localStorage.setItem(CLAVE_SESION, JSON.stringify({ ...BASE, token: tokenQueVence(ahoraEnSegundos() - 60) }));
    expect(leerSesion()).toBeNull();
    expect(localStorage.getItem(CLAVE_SESION)).toBeNull();
  });

  it('un token que no se puede leer cuenta como vencido', () => {
    localStorage.setItem(CLAVE_SESION, JSON.stringify({ ...BASE, token: 'no-es-un-jwt' }));
    expect(expiracionToken('no-es-un-jwt')).toBeNull();
    expect(leerSesion()).toBeNull();
  });

  it('sin backend (modo local) la sesión no lleva token y se mantiene', () => {
    localStorage.setItem(CLAVE_SESION, JSON.stringify(BASE));
    expect(leerSesion()).toMatchObject({ emailCliente: 'camila@correo.cl' });
    expect(tokenActual()).toBeUndefined();
  });
});
