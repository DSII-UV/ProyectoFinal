import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

/** Lo que devuelve GET /catalogo (backend RF-01). */
export interface TipoHabitacion {
  id: number;
  nombre: string;
  descripcion: string;
  capacidad: number;
  tarifa: number;
  amenidades: string[];
  imagenes: string[];
  habitacionesLibres: number;
  noches?: number;
  subtotal?: number;
}

export interface FiltrosCatalogo {
  llegada?: string | null;
  salida?: string | null;
  huespedes?: number | null;
  tipoId?: number | null;
  precioMin?: number | null;
  precioMax?: number | null;
}

/** Convierte los filtros en query params, omitiendo los vacíos. */
export function aParams(filtros: FiltrosCatalogo): HttpParams {
  let params = new HttpParams();
  for (const [clave, valor] of Object.entries(filtros)) {
    if (valor !== null && valor !== undefined && valor !== '') {
      params = params.set(clave, String(valor));
    }
  }
  return params;
}

@Injectable({ providedIn: 'root' })
export class CatalogoService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/catalogo`;

  listar(filtros: FiltrosCatalogo = {}): Observable<TipoHabitacion[]> {
    return this.http.get<TipoHabitacion[]>(this.url, { params: aParams(filtros) });
  }
}
