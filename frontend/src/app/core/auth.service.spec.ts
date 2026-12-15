import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { AuthService, CLAVE_SESION, Sesion, expiracion, leerSesion } from './auth.service';
import { tokenFalso } from './testing';

describe('AuthService', () => {
  let http: HttpTestingController | undefined;

  const crear = () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const controlador = TestBed.inject(HttpTestingController);
    http = controlador;
    return TestBed.inject(AuthService);
  };

  beforeEach(() => {
    localStorage.clear();
    http = undefined;
  });
  afterEach(() => http?.verify());

  it('login guarda la sesión con nombre y rol', () => {
    const auth = crear();
    const token = tokenFalso();
    let recibida: Sesion | undefined;

    auth.login('admin@hotelbahia.com', 'clave').subscribe((s) => (recibida = s));
    const req = http!.expectOne(`${environment.apiUrl}/auth/login`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ email: 'admin@hotelbahia.com', password: 'clave' });
    req.flush({ access_token: token, name: 'Admin', role: 'ADMINISTRADOR' });

    expect(recibida).toEqual({ token, nombre: 'Admin', rol: 'ADMINISTRADOR' });
    expect(auth.autenticado()).toBeTrue();
    expect(auth.token()).toBe(token);
    expect(auth.tieneRol('ADMINISTRADOR')).toBeTrue();
    expect(auth.tieneRol('HUESPED', 'RECEPCIONISTA')).toBeFalse();
    expect(JSON.parse(localStorage.getItem(CLAVE_SESION) ?? '{}').rol).toBe('ADMINISTRADOR');
  });

  it('recupera la sesión guardada al recargar la página', () => {
    const sesion: Sesion = { token: tokenFalso(), nombre: 'Recepción', rol: 'RECEPCIONISTA' };
    localStorage.setItem(CLAVE_SESION, JSON.stringify(sesion));
    expect(crear().sesion()).toEqual(sesion);
  });

  it('logout borra la sesión', () => {
    localStorage.setItem(
      CLAVE_SESION,
      JSON.stringify({ token: tokenFalso(), nombre: 'X', rol: 'HUESPED' }),
    );
    const auth = crear();
    auth.logout();
    expect(auth.autenticado()).toBeFalse();
    expect(auth.rol()).toBeNull();
    expect(auth.token()).toBeNull();
    expect(auth.tieneRol('HUESPED')).toBeFalse();
    expect(localStorage.getItem(CLAVE_SESION)).toBeNull();
  });

  it('inicioPorRol manda a cada rol a su pantalla', () => {
    const auth = crear();
    expect(auth.inicioPorRol('ADMINISTRADOR')).toBe('/admin');
    expect(auth.inicioPorRol('RECEPCIONISTA')).toBe('/recepcion');
    expect(auth.inicioPorRol('HUESPED')).toBe('/catalogo');
  });

  describe('leerSesion', () => {
    it('descarta un token vencido', () => {
      localStorage.setItem(
        CLAVE_SESION,
        JSON.stringify({ token: tokenFalso(-10), nombre: 'X', rol: 'HUESPED' }),
      );
      expect(leerSesion()).toBeNull();
      expect(localStorage.getItem(CLAVE_SESION)).toBeNull();
    });

    it('devuelve null si no hay nada o si está corrupto', () => {
      expect(leerSesion()).toBeNull();
      localStorage.setItem(CLAVE_SESION, '{no es json');
      expect(leerSesion()).toBeNull();
    });
  });

  describe('expiracion', () => {
    it('lee el exp del token', () => {
      expect(expiracion(tokenFalso(60))).toBeGreaterThan(Date.now() / 1000);
    });

    it('devuelve 0 si el token no se puede leer o no tiene exp', () => {
      expect(expiracion('basura')).toBe(0);
      expect(expiracion(`x.${btoa('{"sub":1}')}.y`)).toBe(0);
    });
  });
});
