import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { JwtPayload } from '../auth/auth.types';
import { DatabaseService } from '../database/database.service';
import { codigoPg } from '../inventory/validation';
import { hoyColombia } from '../reservas/reservas.reglas';
import { ReservasService } from '../reservas/reservas.service';
import { ESTADOS_ACTIVOS, Reserva } from '../reservas/reservas.types';
import { Cuenta, ConsumoCuenta } from './recepcion.types';

const redondear = (n: number) => Math.round(n * 100) / 100;

/**
 * RF-06 Recepción: check-in, check-out, cambio de habitación y cuenta.
 * Los cambios de estado de la reserva pasan por ReservasService (RF-03), que
 * valida las transiciones y detecta cambios concurrentes.
 */
@Injectable()
export class RecepcionService {
  constructor(
    private readonly db: DatabaseService,
    private readonly reservas: ReservasService,
  ) {}

  /** El huésped llega: la reserva pasa a En curso y la habitación a Ocupada. */
  async checkIn(
    codigo: string,
    usuario: JwtPayload,
    hoy: string = hoyColombia(),
  ): Promise<Reserva> {
    let reserva = await this.reservas.obtener(codigo, usuario);
    if (hoy < reserva.llegada) {
      throw new ConflictException(
        `El check-in de esta reserva es a partir del ${reserva.llegada}`,
      );
    }
    if (hoy >= reserva.salida) {
      throw new ConflictException('La fecha de salida de esta reserva ya pasó');
    }
    const habitacion = await this.estadoHabitacion(reserva.habitacion.id);
    if (habitacion === 'EN_MANTENIMIENTO' || habitacion === 'OCUPADA') {
      throw new ConflictException(
        `La habitación ${reserva.habitacion.numero} está ${habitacion.replace('_', ' ').toLowerCase()}`,
      );
    }
    if (reserva.estado === 'PENDIENTE') {
      reserva = await this.reservas.cambiarEstado(
        codigo,
        { estado: 'CONFIRMADA' },
        usuario,
      );
    }
    reserva = await this.reservas.cambiarEstado(
      codigo,
      { estado: 'EN_CURSO' },
      usuario,
    );
    await this.marcarHabitacion(reserva.habitacion.id, 'OCUPADA');
    return reserva;
  }

  /** El huésped se va: la reserva finaliza y la habitación queda En limpieza. */
  async checkOut(codigo: string, usuario: JwtPayload): Promise<Cuenta> {
    const reserva = await this.reservas.cambiarEstado(
      codigo,
      { estado: 'FINALIZADA' },
      usuario,
    );
    await this.marcarHabitacion(reserva.habitacion.id, 'EN_LIMPIEZA');
    return this.cuenta(codigo, usuario);
  }

  /**
   * Mueve la reserva a otra habitación con capacidad suficiente y libre en
   * las mismas fechas. Se conserva la tarifa pactada. Si el huésped ya está
   * alojado, la habitación anterior pasa a limpieza y la nueva a ocupada.
   */
  async cambiarHabitacion(
    codigo: string,
    body: unknown,
    usuario: JwtPayload,
  ): Promise<Reserva> {
    const nuevaId = (body as { habitacionId?: unknown } | null)?.habitacionId;
    if (!Number.isInteger(nuevaId) || (nuevaId as number) <= 0) {
      throw new BadRequestException('habitacionId debe ser un entero positivo');
    }
    const reserva = await this.reservas.obtener(codigo, usuario);
    if (!(ESTADOS_ACTIVOS as readonly string[]).includes(reserva.estado)) {
      throw new ConflictException(
        `Una reserva ${reserva.estado} no se puede cambiar de habitación`,
      );
    }
    if (nuevaId === reserva.habitacion.id) {
      throw new BadRequestException('La reserva ya está en esa habitación');
    }

    const { rows } = await this.db.query<{
      status: string;
      number: string;
      capacity: number;
      libre: boolean;
    }>(
      `SELECT r.status, r.number, t.capacity,
              NOT EXISTS (
                SELECT 1 FROM reservations x
                WHERE x.room_id = r.id AND x.id <> $2
                  AND x.status = ANY($5::text[])
                  AND x.check_in < $4::date AND x.check_out > $3::date
              ) AS libre
       FROM rooms r JOIN room_types t ON t.id = r.type_id
       WHERE r.id = $1`,
      [nuevaId, reserva.id, reserva.llegada, reserva.salida, ESTADOS_ACTIVOS],
    );
    const nueva = rows[0];
    if (!nueva) throw new NotFoundException('La habitación no existe');
    if (nueva.status === 'EN_MANTENIMIENTO') {
      throw new ConflictException('La habitación está en mantenimiento');
    }
    if (reserva.huespedes > nueva.capacity) {
      throw new BadRequestException(
        `La habitación ${nueva.number} admite máximo ${nueva.capacity} huéspedes`,
      );
    }
    if (
      !nueva.libre ||
      (reserva.estado === 'EN_CURSO' && nueva.status === 'OCUPADA')
    ) {
      throw new ConflictException(
        `La habitación ${nueva.number} no está libre en esas fechas`,
      );
    }

    try {
      const { rowCount } = await this.db.query(
        `UPDATE reservations SET room_id = $1, updated_at = now()
         WHERE id = $2 AND room_id = $3 AND status = $4`,
        [nuevaId, reserva.id, reserva.habitacion.id, reserva.estado],
      );
      if (!rowCount) {
        throw new ConflictException(
          'La reserva cambió mientras tanto; vuelve a intentarlo',
        );
      }
    } catch (error) {
      // 23P01: otra reserva tomó la habitación al mismo tiempo (RF-09).
      // 40P01: deadlock con esa otra reserva; PostgreSQL abortó esta.
      if (['23P01', '40P01'].includes(codigoPg(error) ?? '')) {
        throw new ConflictException(
          `La habitación ${nueva.number} no está libre en esas fechas`,
        );
      }
      throw error;
    }

    if (reserva.estado === 'EN_CURSO') {
      await this.marcarHabitacion(reserva.habitacion.id, 'EN_LIMPIEZA');
      await this.marcarHabitacion(nuevaId as number, 'OCUPADA');
    }
    return this.reservas.obtener(codigo, usuario);
  }

  /** Cuenta = hospedaje + consumos del minibar + cargo por cancelación. */
  async cuenta(codigo: string, usuario: JwtPayload): Promise<Cuenta> {
    const reserva = await this.reservas.obtener(codigo, usuario);
    const { rows } = await this.db.query<ConsumoCuenta>(
      `SELECT i.name AS producto, c.quantity AS cantidad,
              c.unit_price::float8 AS "precioUnitario", c.total::float8 AS total,
              c.created_at AS fecha
       FROM consumptions c JOIN items i ON i.id = c.item_id
       WHERE c.reservation_id = $1
       ORDER BY c.created_at, c.id`,
      [reserva.id],
    );
    const hospedaje = reserva.estado === 'CANCELADA' ? 0 : reserva.total;
    const consumos = redondear(rows.reduce((s, c) => s + c.total, 0));
    return {
      reserva,
      hospedaje,
      consumos: rows,
      totalConsumos: consumos,
      cargoCancelacion: reserva.cargoCancelacion,
      total: redondear(hospedaje + consumos + reserva.cargoCancelacion),
      generadaEn: new Date().toISOString(),
    };
  }

  private async estadoHabitacion(id: number): Promise<string> {
    const { rows } = await this.db.query<{ status: string }>(
      'SELECT status FROM rooms WHERE id = $1',
      [id],
    );
    return rows[0]?.status ?? 'DISPONIBLE';
  }

  private async marcarHabitacion(id: number, estado: string): Promise<void> {
    await this.db.query('UPDATE rooms SET status = $1 WHERE id = $2', [
      estado,
      id,
    ]);
  }
}
