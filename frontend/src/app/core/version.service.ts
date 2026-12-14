import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, of } from 'rxjs';
import { environment } from '../../environments/environment';

export interface InfoVersion {
  version: string;
  commit: string;
}

export const SIN_DATOS: InfoVersion = { version: '?', commit: '?' };

/**
 * - Frontend: /version.json lo escribe el Dockerfile del frontend con los
 *   build args VERSION y COMMIT (en desarrollo vale dev/local).
 * - Backend: GET /version de la API.
 */
@Injectable({ providedIn: 'root' })
export class VersionService {
  private readonly http = inject(HttpClient);

  frontend(): Observable<InfoVersion> {
    return this.http.get<InfoVersion>('/version.json').pipe(catchError(() => of(SIN_DATOS)));
  }

  backend(): Observable<InfoVersion> {
    return this.http
      .get<InfoVersion>(`${environment.apiUrl}/version`)
      .pipe(catchError(() => of(SIN_DATOS)));
  }
}

/** Primeros 7 caracteres del commit, como los muestra GitHub. */
export function commitCorto(commit: string): string {
  return commit.length > 7 ? commit.slice(0, 7) : commit;
}
