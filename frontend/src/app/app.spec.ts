import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { environment } from '../environments/environment';
import { App } from './app';
import { AuthService, CLAVE_SESION, Rol } from './core/auth.service';
import { tokenFalso } from './core/testing';

describe('App', () => {
  let http: HttpTestingController;

  const crear = (rol: Rol | null = null) => {
    localStorage.clear();
    if (rol) {
      localStorage.setItem(
        CLAVE_SESION,
        JSON.stringify({ token: tokenFalso(), nombre: 'Paula', rol }),
      );
    }
    TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    http.expectOne('/version.json').flush({ version: '0.2.0', commit: '0123456789abcdef' });
    http.expectOne(`${environment.apiUrl}/version`).flush({ version: '0.2.0', commit: 'fedcba98' });
    fixture.detectChanges();
    return fixture;
  };

  const enlaces = (el: HTMLElement) =>
    Array.from(el.querySelectorAll('nav a')).map((a) => a.textContent?.trim());

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('muestra el nombre del hotel', () => {
    const el = crear().nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toContain('Hotel Bahía');
  });

  it('muestra la versión y el commit del frontend y de la API', () => {
    const el = crear().nativeElement as HTMLElement;
    const texto = el.querySelector('[data-testid="versiones"]')?.textContent ?? '';
    expect(texto).toContain('Frontend v0.2.0 (0123456)');
    expect(texto).toContain('API v0.2.0 (fedcba9)');
  });

  it('sin sesión solo muestra Habitaciones e Iniciar sesión', () => {
    const el = crear().nativeElement as HTMLElement;
    expect(enlaces(el)).toEqual(['Habitaciones']);
    expect(el.textContent).toContain('Iniciar sesión');
  });

  it('el huésped ve Reservas', () => {
    const el = crear('HUESPED').nativeElement as HTMLElement;
    expect(enlaces(el)).toEqual(['Habitaciones', 'Reservas']);
    expect(el.textContent).toContain('Hola, Paula');
  });

  it('la recepcionista ve Recepción', () => {
    const el = crear('RECEPCIONISTA').nativeElement as HTMLElement;
    expect(enlaces(el)).toEqual(['Habitaciones', 'Reservas', 'Recepción']);
  });

  it('el administrador ve todo', () => {
    const el = crear('ADMINISTRADOR').nativeElement as HTMLElement;
    expect(enlaces(el)).toEqual(['Habitaciones', 'Reservas', 'Recepción', 'Administración']);
  });

  it('Salir cierra la sesión y vuelve al catálogo', () => {
    const fixture = crear('HUESPED');
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('.usuario button')!
      .click();
    fixture.detectChanges();
    expect(TestBed.inject(AuthService).autenticado()).toBeFalse();
    expect(navigate).toHaveBeenCalledWith(['/catalogo']);
    expect(enlaces(fixture.nativeElement as HTMLElement)).toEqual(['Habitaciones']);
  });
});
