import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { JwtPayload } from '../auth/auth.types';
import { DatabaseService } from '../database/database.service';
import { codigoPg } from '../inventory/validation';
import {
  cargoCancelacion,
  generarCodigo,
  SolicitudReserva,
  validarEstado,
  validarSolicitud,
  validarTransicion,
} from './reservas.reglas';
import { ESTADOS_ACTIVOS, EstadoReserva, Reserva } from './reservas.types';
import { cotizar, esTemporadaAlta, RECARGO_TEMPORADA_ALTA } from './tarifas';

/** Fila tal como sale de PostgreSQL. */
export interface ReservaRow {
  id: number;
  code: string;
  room_id: number;
  room_number: string;
  type_name: string;
  user_id: number | null;
  guest_name: string;
  guest_email: string;
  guests: number;
  check_in: string;
  check_out: string;
  nights: number;
  high_season_nights: number;
  nightly_rate: number;
  total: number;
  cancellation_fee: number;
  status: EstadoReserva;
  created_at: Date;
}

interface HabitacionRow {
  id: number;
  status: string;
  capacity: number;
  nightly_rate: number;
}

const SELECT = `
  SELECT x.id, x.code, x.room_id, r.number AS room_number, t.name AS type_name,
         x.user_id, x.guest_name, x.guest_email, x.guests,
         x.check_in::text AS check_in, x.check_out::text AS check_out,
         x.nights, x.high_season_nights,
         x.nightly_rate::float8 AS nightly_rate, x.total::float8 AS total,
         x.cancellation_fee::float8 AS cancellation_fee,
         x.status, x.created_at
  FROM reservations x
  JOIN rooms r ON r.id = x.room_id
  JOIN room_types t ON t.id = r.type_id`;

/** La habitación $1 no tiene reservas activas que se crucen con [$2, $3). */
const SIN_CRUCE = `NOT EXISTS (
    SELECT 1 FROM reservations x
    WHERE x.room_id = r.id
      AND x.status = ANY($4::text[])
      AND x.check_in < $3::date
      AND x.check_out > $2::date)`;

const INTENTOS_CODIGO = 5;

/** Violación de la restricción reservations_sin_cruce (migración 005). */
const CRUCE_CONCURRENTE = '23P01';

/** Deadlock detectado por PostgreSQL: se puede reintentar sin riesgo. */
const DEADLOCK = '40P01';

/** Espacio de los candados consultivos de reservas (pg_advisory_xact_lock). */
const CANDADO_RESERVAS = 3;

const esPersonal = (u: JwtPayload) => u.role !== 'HUESPED';

@Injectable()
export class ReservasService {
  constructor(private readonly db: DatabaseService) {}

  async crear(body: unknown, usuario: JwtPayload): Promise<Reserva> {
    const solicitud = validarSolicitud(body);
    const huesped = await this.datosHuesped(solicitud, usuario);

    for (let intento = 1; ; intento++) {
      // Se vuelve a elegir la habitación en cada intento: si otra reserva
      // simultánea ganó la habitación, al reservar por tipo se toma otra libre.
      const habitacion = solicitud.habitacionId
        ? await this.habitacionPedida(solicitud)
        : await this.habitacionLibreDelTipo(solicitud);
      const c = cotizar(
        solicitud.llegada,
        solicitud.salida,
        habitacion.nightly_rate,
      );
      try {
        const { rows } = await this.db.query<{ code: string }>(
          // El candado por habitación (se libera al terminar la sentencia)
          // pone en fila las reservas simultáneas de la misma habitación: sin
          // él, dos INSERT que se cruzan se esperan entre sí al revisar la
          // restricción de exclusión y PostgreSQL aborta uno por deadlock.
          `WITH candado AS (SELECT pg_advisory_xact_lock(${CANDADO_RESERVAS}, $2))
           INSERT INTO reservations (code, room_id, user_id, created_by,
             guest_name, guest_email, guests, check_in, check_out, nights,
             high_season_nights, nightly_rate, total)
           SELECT $1::varchar, $2::int, $3::int, $4::int, $5::varchar,
                  $6::varchar, $7::int, $8::date, $9::date, $10::int, $11::int,
                  $12::numeric, $13::numeric
           FROM candado
           RETURNING code`,
          [
            generarCodigo(),
            habitacion.id,
            huesped.userId,
            usuario.sub,
            huesped.nombre,
            huesped.email,
            solicitud.huespedes,
            solicitud.llegada,
            solicitud.salida,
            c.noches,
            c.nochesTemporadaAlta,
            c.tarifa,
            c.total,
          ],
        );
        return this.obtener(rows[0].code, usuario);
      } catch (error) {
        const codigo = codigoPg(error);
        const reintentar =
          intento < INTENTOS_CODIGO &&
          // 23505 = código repetido (muy improbable): se genera otro.
          (codigo === '23505' ||
            // 23P01 = otra reserva simultánea tomó la habitación (RF-09).
            (codigo === CRUCE_CONCURRENTE && !solicitud.habitacionId) ||
            // Al reintentar se vuelve a revisar la disponibilidad: si otra
            // reserva ganó la habitación, responde 409.
            codigo === DEADLOCK);
        if (reintentar) continue;
        if (codigo === CRUCE_CONCURRENTE || codigo === DEADLOCK) {
          throw new ConflictException(
            'La habitación ya está reservada en esas fechas',
          );
        }
        throw error;
      }
    }
  }

  async listar(usuario: JwtPayload, estado?: unknown): Promise<Reserva[]> {
    const condiciones: string[] = [];
    const params: unknown[] = [];
    if (!esPersonal(usuario)) {
      params.push(usuario.sub);
      condiciones.push(`x.user_id = $${params.length}`);
    }
    if (estado !== undefined) {
      params.push(validarEstado(estado));
      condiciones.push(`x.status = $${params.length}`);
    }
    const where = condiciones.length
      ? `WHERE ${condiciones.join(' AND ')}`
      : '';
    const { rows } = await this.db.query<ReservaRow>(
      `${SELECT} ${where} ORDER BY x.check_in, x.id`,
      params,
    );
    return rows.map(aReserva);
  }

  /** Un huésped solo ve sus reservas; para él, las ajenas "no existen" (404). */
  async obtener(codigo: string, usuario: JwtPayload): Promise<Reserva> {
    return aReserva(await this.fila(codigo, usuario));
  }

  /** Cambio de estado por Recepción o Administración (confirmar, check-in, check-out). */
  async cambiarEstado(
    codigo: string,
    body: unknown,
    usuario: JwtPayload,
  ): Promise<Reserva> {
    const nuevo = validarEstado((body as { estado?: unknown } | null)?.estado);
    if (nuevo === 'CANCELADA') return this.cancelar(codigo, usuario);

    const actual = await this.fila(codigo, usuario);
    validarTransicion(actual.status, nuevo);
    await this.actualizarEstado(actual, nuevo, 0);
    return this.obtener(codigo, usuario);
  }

  /** Cancelación: sin cargo hasta 48 h antes del check-in; después, la primera noche. */
  async cancelar(
    codigo: string,
    usuario: JwtPayload,
    ahora: Date = new Date(),
  ): Promise<Reserva> {
    const actual = await this.fila(codigo, usuario);
    validarTransicion(actual.status, 'CANCELADA');
    const primeraNoche = esTemporadaAlta(actual.check_in)
      ? Math.round(actual.nightly_rate * (1 + RECARGO_TEMPORADA_ALTA) * 100) /
        100
      : actual.nightly_rate;
    await this.actualizarEstado(
      actual,
      'CANCELADA',
      cargoCancelacion(actual.check_in, primeraNoche, ahora),
    );
    return this.obtener(codigo, usuario);
  }

  private async fila(codigo: string, usuario: JwtPayload): Promise<ReservaRow> {
    const { rows } = await this.db.query<ReservaRow>(
      `${SELECT} WHERE x.code = $1`,
      [codigo.toUpperCase()],
    );
    const fila = rows[0];
    if (!fila || (!esPersonal(usuario) && fila.user_id !== usuario.sub)) {
      throw new NotFoundException(`No existe la reserva ${codigo}`);
    }
    return fila;
  }

  /** Solo actualiza si nadie cambió el estado entre la lectura y la escritura. */
  private async actualizarEstado(
    actual: ReservaRow,
    nuevo: EstadoReserva,
    cargo: number,
  ): Promise<void> {
    const { rowCount } = await this.db.query(
      `UPDATE reservations
         SET status = $1, cancellation_fee = $2, updated_at = now()
       WHERE id = $3 AND status = $4`,
      [nuevo, cargo, actual.id, actual.status],
    );
    if (!rowCount) {
      throw new ConflictException(
        'La reserva cambió de estado mientras tanto; vuelve a intentarlo',
      );
    }
  }

  /**
   * El huésped reserva a su nombre. Recepción y Administración reservan para
   * otra persona y deben indicar su nombre y correo; si ese correo es de una
   * cuenta de huésped, la reserva queda asociada a ella.
   */
  private async datosHuesped(s: SolicitudReserva, usuario: JwtPayload) {
    if (!esPersonal(usuario)) {
      const { rows } = await this.db.query<{ name: string; email: string }>(
        'SELECT name, email FROM users WHERE id = $1',
        [usuario.sub],
      );
      if (!rows[0]) throw new NotFoundException('El usuario no existe');
      return {
        userId: usuario.sub,
        nombre: rows[0].name,
        email: rows[0].email,
      };
    }
    if (!s.nombreHuesped || !s.emailHuesped) {
      throw new BadRequestException(
        'nombreHuesped y emailHuesped son obligatorios al reservar para otra persona',
      );
    }
    const { rows } = await this.db.query<{ id: number }>(
      `SELECT id FROM users WHERE lower(email) = lower($1) AND role = 'HUESPED'`,
      [s.emailHuesped],
    );
    return {
      userId: rows[0]?.id ?? null,
      nombre: s.nombreHuesped,
      email: s.emailHuesped,
    };
  }

  private async habitacionPedida(s: SolicitudReserva): Promise<HabitacionRow> {
    const { rows } = await this.db.query<HabitacionRow & { libre: boolean }>(
      `SELECT r.id, r.status, t.capacity, t.nightly_rate::float8 AS nightly_rate,
              ${SIN_CRUCE} AS libre
       FROM rooms r JOIN room_types t ON t.id = r.type_id
       WHERE r.id = $1`,
      [s.habitacionId, s.llegada, s.salida, ESTADOS_ACTIVOS],
    );
    const h = rows[0];
    if (!h) throw new NotFoundException('La habitación no existe');
    if (h.status === 'EN_MANTENIMIENTO') {
      throw new ConflictException(
        'La habitación está en mantenimiento y no se puede reservar',
      );
    }
    this.validarCapacidad(s.huespedes, h.capacity);
    if (!h.libre) {
      throw new ConflictException(
        'La habitación ya está reservada en esas fechas',
      );
    }
    return h;
  }

  private async habitacionLibreDelTipo(
    s: SolicitudReserva,
  ): Promise<HabitacionRow> {
    const tipo = await this.db.query<{ capacity: number }>(
      'SELECT capacity FROM room_types WHERE id = $1',
      [s.tipoId],
    );
    if (!tipo.rows[0]) {
      throw new NotFoundException('El tipo de habitación no existe');
    }
    this.validarCapacidad(s.huespedes, tipo.rows[0].capacity);

    const { rows } = await this.db.query<HabitacionRow>(
      `SELECT r.id, r.status, t.capacity, t.nightly_rate::float8 AS nightly_rate
       FROM rooms r JOIN room_types t ON t.id = r.type_id
       WHERE r.type_id = $1 AND r.status <> 'EN_MANTENIMIENTO' AND ${SIN_CRUCE}
       ORDER BY r.number
       LIMIT 1`,
      [s.tipoId, s.llegada, s.salida, ESTADOS_ACTIVOS],
    );
    if (!rows[0]) {
      throw new ConflictException(
        'No hay habitaciones libres de ese tipo en esas fechas',
      );
    }
    return rows[0];
  }

  private validarCapacidad(huespedes: number, capacidad: number): void {
    if (huespedes > capacidad) {
      throw new BadRequestException(
        `La habitación admite máximo ${capacidad} huéspedes`,
      );
    }
  }
}

export function aReserva(f: ReservaRow): Reserva {
  return {
    id: f.id,
    codigo: f.code,
    habitacion: { id: f.room_id, numero: f.room_number, tipo: f.type_name },
    huesped: { nombre: f.guest_name, email: f.guest_email },
    huespedes: f.guests,
    llegada: f.check_in,
    salida: f.check_out,
    noches: f.nights,
    nochesTemporadaAlta: f.high_season_nights,
    tarifa: f.nightly_rate,
    total: f.total,
    cargoCancelacion: f.cancellation_fee,
    estado: f.status,
    creadaEn: new Date(f.created_at).toISOString(),
  };
}
