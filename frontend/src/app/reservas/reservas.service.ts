import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export type EstadoReserva = 'PENDIENTE' | 'CONFIRMADA' | 'EN_CURSO' | 'FINALIZADA' | 'CANCELADA';

/** Lo que devuelve el backend en /reservas (RF-03). */
export interface Reserva {
  id: number;
  codigo: string;
  habitacion: { id: number; numero: string; tipo: string };
  huesped: { nombre: string; email: string };
  huespedes: number;
  llegada: string;
  salida: string;
  noches: number;
  nochesTemporadaAlta: number;
  tarifa: number;
  total: number;
  cargoCancelacion: number;
  estado: EstadoReserva;
  creadaEn: string;
}

export interface NuevaReserva {
  tipoId: number;
  llegada: string;
  salida: string;
  huespedes: number;
  nombreHuesped?: string;
  emailHuesped?: string;
}

@Injectable({ providedIn: 'root' })
export class ReservasService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/reservas`;

  listar(estado?: EstadoReserva | null): Observable<Reserva[]> {
    const params = estado ? new HttpParams().set('estado', estado) : undefined;
    return this.http.get<Reserva[]>(this.url, { params });
  }

  crear(reserva: NuevaReserva): Observable<Reserva> {
    return this.http.post<Reserva>(this.url, reserva);
  }

  cancelar(codigo: string): Observable<Reserva> {
    return this.http.patch<Reserva>(`${this.url}/${codigo}/cancelar`, {});
  }
}
