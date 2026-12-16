import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export const ESTADOS_HABITACION = [
  'DISPONIBLE',
  'OCUPADA',
  'EN_LIMPIEZA',
  'EN_MANTENIMIENTO',
] as const;
export type EstadoHabitacion = (typeof ESTADOS_HABITACION)[number];

/** /room-types (backend RF-04). */
export interface TipoInventario {
  id: number;
  name: string;
  description: string;
  capacity: number;
  nightly_rate: number;
  amenities: string[];
  images: string[];
}

/** /rooms (backend RF-04). */
export interface HabitacionInventario {
  id: number;
  number: string;
  floor: number;
  type_id: number;
  type_name: string;
  status: EstadoHabitacion;
}

export type NuevoTipo = Pick<
  TipoInventario,
  'name' | 'description' | 'capacity' | 'nightly_rate' | 'amenities'
>;
export type NuevaHabitacion = Pick<HabitacionInventario, 'number' | 'floor' | 'type_id'>;

@Injectable({ providedIn: 'root' })
export class InventarioService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  tipos(): Observable<TipoInventario[]> {
    return this.http.get<TipoInventario[]>(`${this.api}/room-types`);
  }

  crearTipo(tipo: NuevoTipo): Observable<TipoInventario> {
    return this.http.post<TipoInventario>(`${this.api}/room-types`, tipo);
  }

  actualizarTipo(id: number, cambios: Partial<NuevoTipo>): Observable<TipoInventario> {
    return this.http.patch<TipoInventario>(`${this.api}/room-types/${id}`, cambios);
  }

  borrarTipo(id: number): Observable<void> {
    return this.http.delete<void>(`${this.api}/room-types/${id}`);
  }

  habitaciones(): Observable<HabitacionInventario[]> {
    return this.http.get<HabitacionInventario[]>(`${this.api}/rooms`);
  }

  crearHabitacion(h: NuevaHabitacion): Observable<HabitacionInventario> {
    return this.http.post<HabitacionInventario>(`${this.api}/rooms`, h);
  }

  cambiarEstado(id: number, status: EstadoHabitacion): Observable<HabitacionInventario> {
    return this.http.patch<HabitacionInventario>(`${this.api}/rooms/${id}/status`, { status });
  }

  borrarHabitacion(id: number): Observable<void> {
    return this.http.delete<void>(`${this.api}/rooms/${id}`);
  }
}
