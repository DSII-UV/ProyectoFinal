import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

/** GET /panel (backend RF-07). */
export interface Panel {
  hoy: {
    fecha: string;
    habitaciones: number;
    ocupadas: number;
    porcentaje: number;
    llegadas: number;
    salidas: number;
    existenciasBajas: number;
  };
  ocupacionDiaria: { fecha: string; ocupadas: number; porcentaje: number }[];
  ingresosPorMes: {
    mes: string;
    hospedaje: number;
    consumos: number;
    cancelaciones: number;
    total: number;
  }[];
  reservasPorEstado: Record<string, number>;
}

/** GET /supplies/low-stock (backend RF-05). */
export interface ExistenciaBaja {
  room_number: string;
  item_name: string;
  quantity: number;
  min_quantity: number;
}

@Injectable({ providedIn: 'root' })
export class PanelService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  panel(mes: string): Observable<Panel> {
    return this.http.get<Panel>(`${this.api}/panel`, { params: new HttpParams().set('mes', mes) });
  }

  existenciasBajas(): Observable<ExistenciaBaja[]> {
    return this.http.get<ExistenciaBaja[]>(`${this.api}/supplies/low-stock`);
  }
}
