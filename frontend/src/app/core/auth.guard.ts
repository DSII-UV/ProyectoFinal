import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService, Rol } from './auth.service';

/**
 * Protege una ruta por rol. Sin roles, basta con haber iniciado sesión.
 *   canActivate: [rolGuard('ADMINISTRADOR')]
 */
export const rolGuard =
  (...roles: Rol[]): CanActivateFn =>
  (_route, state) => {
    const auth = inject(AuthService);
    const router = inject(Router);
    if (!auth.autenticado()) {
      return router.createUrlTree(['/login'], { queryParams: { volver: state.url } });
    }
    if (roles.length > 0 && !auth.tieneRol(...roles)) {
      return router.createUrlTree(['/catalogo']);
    }
    return true;
  };
