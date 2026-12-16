import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

/** GET /supplies/rooms/:id/stock (backend RF-05). */
export interface Existencia {
  item_id: number;
  name: string;
  category: 'TOALLAS' | 'KITS' | 'MINIBAR';
  quantity: number;
  min_quantity: number;
}

/** GET /consumptions (backend RF-05). */
export interface Consumo {
  id: number;
  room_number: string;
  item_name: string;
  reservation_id: number | null;
  quantity: number;
  total: number;
  created_at: string;
}

export interface Alerta {
  room_number: string;
  item_name: string;
  quantity: number;
  min_quantity: number;
}

@Injectable({ providedIn: 'root' })
export class DotacionService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  existencias(roomId: number): Observable<Existencia[]> {
    return this.http.get<Existencia[]>(`${this.api}/supplies/rooms/${roomId}/stock`);
  }

  reponer(roomId: number, itemId: number, quantity: number): Observable<unknown> {
    return this.http.put(`${this.api}/supplies/rooms/${roomId}/stock/${itemId}`, { quantity });
  }

  bajas(): Observable<Alerta[]> {
    return this.http.get<Alerta[]>(`${this.api}/supplies/low-stock`);
  }

  consumir(
    roomId: number,
    itemId: number,
    quantity: number,
    reservationId: number | null,
  ): Observable<unknown> {
    return this.http.post(`${this.api}/consumptions`, {
      room_id: roomId,
      item_id: itemId,
      quantity,
      ...(reservationId ? { reservation_id: reservationId } : {}),
    });
  }

  consumos(roomId: number): Observable<{ items: Consumo[]; total: number }> {
    return this.http.get<{ items: Consumo[]; total: number }>(`${this.api}/consumptions`, {
      params: new HttpParams().set('room_id', roomId),
    });
  }
}
