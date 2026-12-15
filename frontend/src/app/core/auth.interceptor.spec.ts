import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { environment } from '../../environments/environment';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';

describe('authInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let auth: jasmine.SpyObj<AuthService>;
  let router: Router;
  const API = environment.apiUrl;

  beforeEach(() => {
    auth = jasmine.createSpyObj<AuthService>('AuthService', ['token', 'logout']);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: auth },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
  });

  afterEach(() => backend.verify());

  it('agrega el token a las peticiones hacia la API', () => {
    auth.token.and.returnValue('abc');
    http.get(`${API}/reservas`).subscribe();
    const req = backend.expectOne(`${API}/reservas`);
    expect(req.request.headers.get('Authorization')).toBe('Bearer abc');
    req.flush([]);
  });

  it('no agrega nada si no hay sesión', () => {
    auth.token.and.returnValue(null);
    http.get(`${API}/catalogo`).subscribe();
    const req = backend.expectOne(`${API}/catalogo`);
    expect(req.request.headers.has('Authorization')).toBeFalse();
    req.flush([]);
  });

  it('no envía el token a otros dominios', () => {
    auth.token.and.returnValue('abc');
    http.get('/version.json').subscribe();
    const req = backend.expectOne('/version.json');
    expect(req.request.headers.has('Authorization')).toBeFalse();
    req.flush({});
  });

  it('con 401 cierra la sesión y manda al login', () => {
    auth.token.and.returnValue('vencido');
    let status = 0;
    http
      .get(`${API}/reservas`)
      .subscribe({ error: (e: { status: number }) => (status = e.status) });
    backend.expectOne(`${API}/reservas`).flush('', { status: 401, statusText: 'Unauthorized' });

    expect(status).toBe(401);
    expect(auth.logout).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/login'], jasmine.any(Object));
  });

  it('un 401 del propio login no cierra sesión (son credenciales malas)', () => {
    auth.token.and.returnValue(null);
    http.post(`${API}/auth/login`, {}).subscribe({ error: () => undefined });
    backend.expectOne(`${API}/auth/login`).flush('', { status: 401, statusText: 'Unauthorized' });
    expect(auth.logout).not.toHaveBeenCalled();
  });

  it('otros errores pasan sin cerrar sesión', () => {
    auth.token.and.returnValue('abc');
    http.get(`${API}/reservas`).subscribe({ error: () => undefined });
    backend.expectOne(`${API}/reservas`).flush('', { status: 500, statusText: 'Error' });
    expect(auth.logout).not.toHaveBeenCalled();
  });
});
