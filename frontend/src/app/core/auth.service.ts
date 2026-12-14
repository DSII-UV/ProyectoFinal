import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../environments/environment';

export type Rol = 'HUESPED' | 'RECEPCIONISTA' | 'ADMINISTRADOR';

export interface Sesion {
  token: string;
  nombre: string;
  rol: Rol;
}

/** Respuesta de POST /auth/login (backend, RF-08). */
interface LoginResponse {
  access_token: string;
  name: string;
  role: Rol;
}

export const CLAVE_SESION = 'hotel-bahia.sesion';

/** Lee el campo exp (segundos) del JWT. Devuelve 0 si el token no se puede leer. */
export function expiracion(token: string): number {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const { exp } = JSON.parse(atob(payload)) as { exp?: number };
    return typeof exp === 'number' ? exp : 0;
  } catch {
    return 0;
  }
}

/** Recupera la sesión guardada, descartándola si el token ya venció. */
export function leerSesion(ahora = Date.now()): Sesion | null {
  try {
    const crudo = localStorage.getItem(CLAVE_SESION);
    if (!crudo) return null;
    const sesion = JSON.parse(crudo) as Sesion;
    if (expiracion(sesion.token) * 1000 <= ahora) {
      localStorage.removeItem(CLAVE_SESION);
      return null;
    }
    return sesion;
  } catch {
    return null;
  }
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly _sesion = signal<Sesion | null>(leerSesion());

  readonly sesion = this._sesion.asReadonly();
  readonly autenticado = computed(() => this._sesion() !== null);
  readonly rol = computed(() => this._sesion()?.rol ?? null);

  login(email: string, password: string): Observable<Sesion> {
    return this.http
      .post<LoginResponse>(`${environment.apiUrl}/auth/login`, { email, password })
      .pipe(
        map((res) => {
          const sesion: Sesion = { token: res.access_token, nombre: res.name, rol: res.role };
          localStorage.setItem(CLAVE_SESION, JSON.stringify(sesion));
          this._sesion.set(sesion);
          return sesion;
        }),
      );
  }

  logout(): void {
    localStorage.removeItem(CLAVE_SESION);
    this._sesion.set(null);
  }

  token(): string | null {
    return this._sesion()?.token ?? null;
  }

  tieneRol(...roles: Rol[]): boolean {
    const rol = this.rol();
    return rol !== null && roles.includes(rol);
  }

  /** Pantalla a la que va cada rol después de iniciar sesión. */
  inicioPorRol(rol: Rol): string {
    switch (rol) {
      case 'ADMINISTRADOR':
        return '/admin';
      case 'RECEPCIONISTA':
        return '/recepcion';
      default:
        return '/catalogo';
    }
  }
}
