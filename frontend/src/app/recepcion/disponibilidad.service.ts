import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { FiltrosCatalogo, aParams } from '../catalogo/catalogo.service';

export type EstadoDia = 'LIBRE' | 'RESERVADA' | 'OCUPADA' | 'MANTENIMIENTO';

/** GET /disponibilidad/calendario (backend RF-02). */
export interface Calendario {
  mes: string;
  dias: string[];
  habitaciones: {
    id: number;
    numero: string;
    piso: number;
    tipo: string;
    estado: string;
    dias: EstadoDia[];
  }[];
  ocupacion: { fecha: string; ocupadas: number; total: number; porcentaje: number }[];
}

/** GET /disponibilidad (backend RF-02). */
export interface HabitacionLibre {
  id: number;
  numero: string;
  piso: number;
  tipoId: number;
  tipo: string;
  capacidad: number;
  tarifa: number;
  noches: number;
  subtotal: number;
}

@Injectable({ providedIn: 'root' })
export class DisponibilidadService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/disponibilidad`;

  calendario(mes: string): Observable<Calendario> {
    return this.http.get<Calendario>(`${this.url}/calendario`, {
      params: new HttpParams().set('mes', mes),
    });
  }

  libres(filtros: FiltrosCatalogo): Observable<HabitacionLibre[]> {
    return this.http.get<HabitacionLibre[]>(this.url, { params: aParams(filtros) });
  }
}

/** Suma (o resta) meses a 'AAAA-MM'. */
export function moverMes(mes: string, delta: number): string {
  const [anio, m] = mes.split('-').map(Number);
  const fecha = new Date(Date.UTC(anio, m - 1 + delta, 1));
  return fecha.toISOString().slice(0, 7);
}
