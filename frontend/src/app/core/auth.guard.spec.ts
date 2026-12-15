import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
  UrlTree,
  provideRouter,
} from '@angular/router';
import { rolGuard } from './auth.guard';
import { AuthService, Rol } from './auth.service';

describe('rolGuard', () => {
  let rolActual: Rol | null;

  beforeEach(() => {
    rolActual = null;
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            autenticado: () => rolActual !== null,
            tieneRol: (...roles: Rol[]) => rolActual !== null && roles.includes(rolActual),
          },
        },
      ],
    });
  });

  const ejecutar = (...roles: Rol[]) =>
    TestBed.runInInjectionContext(() =>
      rolGuard(...roles)({} as ActivatedRouteSnapshot, { url: '/admin' } as RouterStateSnapshot),
    );
  const url = (r: unknown) => TestBed.inject(Router).serializeUrl(r as UrlTree);

  it('sin sesión manda al login recordando a dónde quería ir', () => {
    expect(url(ejecutar('ADMINISTRADOR'))).toBe('/login?volver=%2Fadmin');
  });

  it('con un rol sin permiso manda al catálogo', () => {
    rolActual = 'HUESPED';
    expect(url(ejecutar('ADMINISTRADOR'))).toBe('/catalogo');
  });

  it('deja pasar al rol correcto', () => {
    rolActual = 'ADMINISTRADOR';
    expect(ejecutar('ADMINISTRADOR')).toBeTrue();
  });

  it('sin roles basta con haber iniciado sesión', () => {
    rolActual = 'HUESPED';
    expect(ejecutar()).toBeTrue();
  });
});
