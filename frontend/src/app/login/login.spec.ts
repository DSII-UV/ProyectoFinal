import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AuthService, Sesion } from '../core/auth.service';
import { Login } from './login';

describe('Login', () => {
  let fixture: ComponentFixture<Login>;
  let el: HTMLElement;
  let auth: jasmine.SpyObj<AuthService>;
  let router: Router;

  beforeEach(async () => {
    auth = jasmine.createSpyObj<AuthService>('AuthService', ['login', 'inicioPorRol']);
    auth.inicioPorRol.and.returnValue('/admin');
    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [provideRouter([]), { provide: AuthService, useValue: auth }],
    }).compileComponents();
    router = TestBed.inject(Router);
    spyOn(router, 'navigateByUrl').and.resolveTo(true);
    fixture = TestBed.createComponent(Login);
    el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  const llenar = (email: string, password: string) => {
    for (const [id, valor] of [
      ['email', email],
      ['password', password],
    ]) {
      const input = el.querySelector<HTMLInputElement>(`#${id}`)!;
      input.value = valor;
      input.dispatchEvent(new Event('input'));
    }
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  };

  const SESION: Sesion = { token: 't', nombre: 'Admin', rol: 'ADMINISTRADOR' };

  it('con credenciales correctas va a la pantalla de su rol', () => {
    auth.login.and.returnValue(of(SESION));
    llenar('admin@hotelbahia.com', 'clave');
    expect(auth.login).toHaveBeenCalledWith('admin@hotelbahia.com', 'clave');
    expect(auth.inicioPorRol).toHaveBeenCalledWith('ADMINISTRADOR');
    expect(router.navigateByUrl).toHaveBeenCalledWith('/admin');
  });

  it('si venía de una ruta protegida, vuelve a ella', () => {
    fixture.componentRef.setInput('volver', '/recepcion');
    auth.login.and.returnValue(of(SESION));
    llenar('admin@hotelbahia.com', 'clave');
    expect(router.navigateByUrl).toHaveBeenCalledWith('/recepcion');
  });

  it('no envía el formulario si está incompleto', () => {
    llenar('no-es-correo', '');
    expect(auth.login).not.toHaveBeenCalled();
    expect(el.textContent).toContain('Escribe un correo válido');
    expect(el.textContent).toContain('La contraseña es obligatoria');
  });

  it('con 401 muestra credenciales incorrectas', () => {
    auth.login.and.returnValue(throwError(() => new HttpErrorResponse({ status: 401 })));
    llenar('admin@hotelbahia.com', 'mala');
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      'Correo o contraseña incorrectos',
    );
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('si el servidor no responde lo dice', () => {
    auth.login.and.returnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    llenar('admin@hotelbahia.com', 'clave');
    expect(el.textContent).toContain('No pudimos conectar con el servidor');
    expect(el.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBeFalse();
  });
});
