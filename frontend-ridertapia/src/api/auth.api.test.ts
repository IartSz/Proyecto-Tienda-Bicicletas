import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AxiosError, AxiosHeaders } from 'axios';
import AuthApiService from './auth.api';

// MOCK: el cliente HTTP. Cada test define lo que responde el backend
const { get, post, put } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn() }));
vi.mock('./cliente', () => ({ default: { get, post, put, patch: vi.fn(), delete: vi.fn() }, USAR_API: true }));

const errorHttp = (status: number, mensaje = ''): AxiosError =>
  new AxiosError('error', String(status), undefined, undefined,
    { status, statusText: '', data: { mensaje }, headers: {}, config: { headers: new AxiosHeaders() } });

const USUARIO = { rutUsuario: '12345678-5', emailCliente: 'camila@correo.cl', rol: 'CLIENTE', activo: true, fechaCreacion: '2026-10-01T10:00:00' };
const CLIENTE = { rutUsuario: '12345678-5', nombre: 'Camila', apellido: 'Rojas', telefono: '+56911111111', direccion: null, comuna: null };

const DATOS = { rutUsuario: '12.345.678-5', emailCliente: 'Camila@Correo.cl', password: 'secreto12', nombre: 'Camila', apellido: 'Rojas' };

// JWT de prueba que vence en el año 2100
const TOKEN = ['e30', btoa(JSON.stringify({ exp: 4102444800 })), 'firma'].join('.');
const LOGIN = { token: TOKEN, expiraEn: '2100-01-01T00:00:00Z', usuario: USUARIO };
const CON_TOKEN = { headers: { Authorization: `Bearer ${TOKEN}` } };

beforeEach(() => {
  localStorage.clear();
  get.mockReset();
  post.mockReset();
  put.mockReset();
});

describe('AuthApiService (modo backend)', () => {
  it('registrar: crea la cuenta, pide el token y crea el perfil en ms-cliente con ese token', async () => {
    post.mockImplementation(async (url: string) => ({ data: url === '/usuarios' ? USUARIO : url === '/usuarios/login' ? LOGIN : CLIENTE }));

    const resultado = await AuthApiService.registrar(DATOS);

    expect(post.mock.calls[0]).toEqual(['/usuarios', { rutUsuario: '12345678-5', emailCliente: 'camila@correo.cl', password: 'secreto12', rol: 'CLIENTE' }]);
    expect(post.mock.calls[1][0]).toBe('/usuarios/login');
    expect(post.mock.calls[2][0]).toBe('/clientes');
    expect(post.mock.calls[2][2]).toEqual(CON_TOKEN);
    expect(resultado).toMatchObject({ ok: true, sesion: { rutUsuario: '12.345.678-5', nombre: 'Camila', rol: 'CLIENTE', token: TOKEN } });
  });

  it('registrar: un RUT repetido (409) se informa en el campo RUT', async () => {
    post.mockRejectedValue(errorHttp(409, 'Ya existe un usuario con el RUT 12345678-5'));

    const resultado = await AuthApiService.registrar(DATOS);

    expect(resultado).toMatchObject({ ok: false, campo: 'rutUsuario' });
  });

  it('iniciarSesion: correo inexistente avisa que no hay cuenta', async () => {
    get.mockRejectedValue(errorHttp(404));

    expect(await AuthApiService.iniciarSesion('nadie@correo.cl', 'secreto12')).toMatchObject({ ok: false, noExiste: true });
  });

  it('iniciarSesion: clave mala (401) y cuenta desactivada (403)', async () => {
    get.mockResolvedValue({ data: USUARIO });
    post.mockRejectedValueOnce(errorHttp(401)).mockRejectedValueOnce(errorHttp(403));

    expect(await AuthApiService.iniciarSesion(USUARIO.emailCliente, 'mala1234')).toMatchObject({ ok: false, error: 'Contraseña incorrecta.' });
    expect(await AuthApiService.iniciarSesion(USUARIO.emailCliente, 'secreto12')).toMatchObject({ ok: false, error: expect.stringContaining('desactivada') });
  });

  it('iniciarSesion: guarda la sesion con el token y los datos del perfil', async () => {
    get.mockImplementation(async (url: string) => ({ data: url.startsWith('/clientes') ? CLIENTE : USUARIO }));
    post.mockResolvedValue({ data: LOGIN });

    const resultado = await AuthApiService.iniciarSesion(USUARIO.emailCliente, 'secreto12');

    expect(resultado).toMatchObject({ ok: true, sesion: { nombre: 'Camila', apellido: 'Rojas', token: TOKEN } });
    expect(JSON.parse(localStorage.getItem('usuario') ?? '{}')).toMatchObject({ emailCliente: USUARIO.emailCliente, token: TOKEN });
    // El perfil se lee con el token recien emitido
    expect(get).toHaveBeenCalledWith('/clientes/12345678-5', { params: undefined, headers: CON_TOKEN.headers });
  });

  it('actualizarPerfil: el RUT de la cuenta no se puede cambiar', async () => {
    get.mockResolvedValue({ data: USUARIO });

    const resultado = await AuthApiService.actualizarPerfil(USUARIO.emailCliente, { rutUsuario: '11.111.111-1' });

    expect(resultado).toMatchObject({ ok: false, campo: 'rutUsuario' });
    expect(put).not.toHaveBeenCalled();
  });

  it('actualizarPerfil: un correo nuevo se guarda en ms-usuario', async () => {
    get.mockImplementation(async (url: string) => ({ data: url.startsWith('/clientes') ? CLIENTE : USUARIO }));
    put.mockImplementation(async (url: string) => ({ data: url.startsWith('/usuarios') ? { ...USUARIO, emailCliente: 'nueva@correo.cl' } : CLIENTE }));

    const resultado = await AuthApiService.actualizarPerfil(USUARIO.emailCliente, { emailCliente: 'Nueva@Correo.cl' });

    expect(put).toHaveBeenCalledWith('/usuarios/12345678-5', { emailCliente: 'nueva@correo.cl', rol: 'CLIENTE' });
    expect(resultado).toMatchObject({ ok: true, sesion: { emailCliente: 'nueva@correo.cl' } });
  });

  it('actualizarPerfil: cambiar el rol se guarda en ms-usuario con el correo actual', async () => {
    get.mockImplementation(async (url: string) => ({ data: url.startsWith('/clientes') ? CLIENTE : USUARIO }));
    put.mockImplementation(async (url: string) => ({ data: url.startsWith('/usuarios') ? { ...USUARIO, rol: 'ADMIN' } : CLIENTE }));

    const resultado = await AuthApiService.actualizarPerfil(USUARIO.emailCliente, { rol: 'ADMIN' });

    expect(put).toHaveBeenCalledWith('/usuarios/12345678-5', { emailCliente: 'camila@correo.cl', rol: 'ADMIN' });
    expect(resultado).toMatchObject({ ok: true, sesion: { rol: 'ADMIN' } });
  });

  it('actualizarPerfil: un correo ya usado (409) se informa en el campo correo', async () => {
    get.mockResolvedValue({ data: USUARIO });
    put.mockRejectedValue(errorHttp(409, 'Ya existe un usuario con el email nueva@correo.cl'));

    const resultado = await AuthApiService.actualizarPerfil(USUARIO.emailCliente, { emailCliente: 'nueva@correo.cl' });

    expect(resultado).toMatchObject({ ok: false, campo: 'emailCliente', error: 'Ya existe una cuenta con ese correo.' });
  });

  it('actualizarPerfil: envía el teléfono sin espacios y conserva dirección y comuna', async () => {
    get.mockImplementation(async (url: string) => ({ data: url.startsWith('/clientes') ? { ...CLIENTE, comuna: 'Concepción' } : USUARIO }));
    put.mockResolvedValue({ data: CLIENTE });

    await AuthApiService.actualizarPerfil(USUARIO.emailCliente, { nombre: 'Cami', telefono: '+56 9 2222 3333' });

    expect(put).toHaveBeenCalledWith('/clientes/12345678-5', expect.objectContaining({ nombre: 'Cami', telefono: '+56922223333', comuna: 'Concepción' }));
  });

  it('cuentaActiva: un comprador sin cuenta se considera activo', async () => {
    get.mockRejectedValue(errorHttp(404));
    expect(await AuthApiService.cuentaActiva('invitado@correo.cl')).toBe(true);
  });
});
