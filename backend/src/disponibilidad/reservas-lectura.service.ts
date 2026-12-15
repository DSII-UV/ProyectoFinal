import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { ESTADOS_ACTIVOS, EstadoReserva } from '../reservas/reservas.types';

/** Lo mínimo de una reserva que necesita el calendario (RF-02). */
export interface ReservaActiva {
  roomId: number;
  checkIn: string; // AAAA-MM-DD, incluido
  checkOut: string; // AAAA-MM-DD, NO incluido: esa noche ya está libre
  estado: EstadoReserva;
}

/**
 * Fragmento SQL "la habitación `alias` tiene una reserva activa (RF-03) que se
 * cruza con [llegada, salida)". Dos rangos se cruzan si cada uno empieza antes
 * de que termine el otro. Los estados activos son los mismos que usa RF-03.
 */
export function sqlReservaQueSeCruza(
  alias: string,
  pLlegada: string,
  pSalida: string,
): string {
  const estados = ESTADOS_ACTIVOS.map((e) => `'${e}'`).join(', ');
  return `EXISTS (
    SELECT 1 FROM reservations re
    WHERE re.room_id = ${alias}.id
      AND re.status IN (${estados})
      AND re.check_in < ${pSalida}
      AND re.check_out > ${pLlegada})`;
}

/** Lee las reservas de la tabla de RF-03 (solo lectura). */
@Injectable()
export class ReservasLecturaService {
  constructor(private readonly db: DatabaseService) {}

  /** Reservas activas que se cruzan con [desde, hasta). */
  async activasEntre(desde: string, hasta: string): Promise<ReservaActiva[]> {
    const { rows } = await this.db.query<ReservaActiva>(
      `SELECT room_id AS "roomId",
              to_char(check_in, 'YYYY-MM-DD') AS "checkIn",
              to_char(check_out, 'YYYY-MM-DD') AS "checkOut",
              status AS estado
       FROM reservations
       WHERE status = ANY($3::text[]) AND check_in < $2 AND check_out > $1
       ORDER BY check_in`,
      [desde, hasta, [...ESTADOS_ACTIVOS]],
    );
    return rows;
  }
}
