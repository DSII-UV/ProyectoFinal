import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export type EstadoReserva = 'PENDIENTE' | 'CONFIRMADA' | 'EN_CURSO' | 'FINALIZADA' | 'CANCELADA';

/** Reserva tal como la devuelve el backend (RF-03). */
export interface Estadia {
  id: number;
  codigo: string;
  habitacion: { id: number; numero: string; tipo: string };
  huesped: { nombre: string; email: string };
  huespedes: number;
  llegada: string;
  salida: string;
  noches: number;
  total: number;
  cargoCancelacion: number;
  estado: EstadoReserva;
}

/** GET /recepcion/:codigo/cuenta (RF-06). */
export interface Cuenta {
  reserva: Estadia;
  hospedaje: number;
  consumos: { producto: string; cantidad: number; precioUnitario: number; total: number }[];
  totalConsumos: number;
  cargoCancelacion: number;
  total: number;
}

/** GET /rooms (RF-04). */
export interface Habitacion {
  id: number;
  number: string;
  type_name: string;
  status: string;
}

@Injectable({ providedIn: 'root' })
export class RecepcionService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  estadias(estado?: EstadoReserva | null): Observable<Estadia[]> {
    const params = estado ? new HttpParams().set('estado', estado) : undefined;
    return this.http.get<Estadia[]>(`${this.api}/reservas`, { params });
  }

  habitaciones(): Observable<Habitacion[]> {
    return this.http.get<Habitacion[]>(`${this.api}/rooms`);
  }

  confirmar(codigo: string): Observable<Estadia> {
    return this.http.patch<Estadia>(`${this.api}/reservas/${codigo}/estado`, {
      estado: 'CONFIRMADA',
    });
  }

  checkIn(codigo: string): Observable<Estadia> {
    return this.http.post<Estadia>(`${this.api}/recepcion/${codigo}/check-in`, {});
  }

  checkOut(codigo: string): Observable<Cuenta> {
    return this.http.post<Cuenta>(`${this.api}/recepcion/${codigo}/check-out`, {});
  }

  cambiarHabitacion(codigo: string, habitacionId: number): Observable<Estadia> {
    return this.http.patch<Estadia>(`${this.api}/recepcion/${codigo}/habitacion`, { habitacionId });
  }

  cuentaPdf(codigo: string): Observable<Blob> {
    return this.http.get(`${this.api}/recepcion/${codigo}/cuenta.pdf`, { responseType: 'blob' });
  }
}
