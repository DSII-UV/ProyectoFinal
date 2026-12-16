import { BadRequestException, Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { hoyColombia } from '../reservas/reservas.reglas';
import { ESTADOS_RESERVA } from '../reservas/reservas.types';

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
  /** Habitaciones ocupadas cada noche del mes. */
  ocupacionDiaria: { fecha: string; ocupadas: number; porcentaje: number }[];
  /** Ingresos de cada mes del año: hospedaje + consumos + cargos de cancelación. */
  ingresosPorMes: {
    mes: string;
    hospedaje: number;
    consumos: number;
    cancelaciones: number;
    total: number;
  }[];
  reservasPorEstado: Record<string, number>;
}

const porcentaje = (parte: number, total: number) =>
  total ? Math.round((parte / total) * 1000) / 10 : 0;

/** Una noche está ocupada si hay una reserva no cancelada que la cubre. */
const OCUPA = `x.status IN ('CONFIRMADA', 'EN_CURSO', 'FINALIZADA', 'PENDIENTE')`;

/** RF-07 Panel administrativo. */
@Injectable()
export class PanelService {
  constructor(private readonly db: DatabaseService) {}

  async panel(mes?: string, hoy: string = hoyColombia()): Promise<Panel> {
    const periodo = mes ?? hoy.slice(0, 7);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(periodo)) {
      throw new BadRequestException('mes debe tener el formato AAAA-MM');
    }
    const anio = periodo.slice(0, 4);

    const [habitaciones, hoyRes, diaria, ingresos, estados] = await Promise.all(
      [
        this.db.query<{ n: number }>('SELECT count(*)::int AS n FROM rooms'),
        this.db.query<{
          ocupadas: number;
          llegadas: number;
          salidas: number;
          bajas: number;
        }>(
          `SELECT
             (SELECT count(DISTINCT x.room_id)::int FROM reservations x
               WHERE ${OCUPA} AND x.check_in <= $1::date AND x.check_out > $1::date) AS ocupadas,
             (SELECT count(*)::int FROM reservations x
               WHERE x.status IN ('PENDIENTE', 'CONFIRMADA') AND x.check_in = $1::date) AS llegadas,
             (SELECT count(*)::int FROM reservations x
               WHERE x.status = 'EN_CURSO' AND x.check_out = $1::date) AS salidas,
             (SELECT count(*)::int FROM room_stock WHERE quantity <= min_quantity) AS bajas`,
          [hoy],
        ),
        this.db.query<{ fecha: string; ocupadas: number }>(
          `SELECT d::date::text AS fecha,
                  (SELECT count(DISTINCT x.room_id)::int FROM reservations x
                    WHERE ${OCUPA} AND x.check_in <= d::date AND x.check_out > d::date) AS ocupadas
           FROM generate_series($1::date,
                                ($1::date + interval '1 month' - interval '1 day'),
                                interval '1 day') d
           ORDER BY d`,
          [`${periodo}-01`],
        ),
        this.db.query<{
          mes: string;
          hospedaje: number;
          consumos: number;
          cancelaciones: number;
        }>(
          `SELECT to_char(m, 'YYYY-MM') AS mes,
                  COALESCE((SELECT sum(x.total) FROM reservations x
                    WHERE x.status IN ('CONFIRMADA', 'EN_CURSO', 'FINALIZADA')
                      AND date_trunc('month', x.check_in) = m), 0)::float8 AS hospedaje,
                  COALESCE((SELECT sum(c.total) FROM consumptions c
                    WHERE date_trunc('month', c.created_at AT TIME ZONE 'America/Bogota') = m), 0)::float8 AS consumos,
                  COALESCE((SELECT sum(x.cancellation_fee) FROM reservations x
                    WHERE x.status = 'CANCELADA'
                      AND date_trunc('month', x.check_in) = m), 0)::float8 AS cancelaciones
           FROM generate_series($1::date, $1::date + interval '11 months', interval '1 month') m
           ORDER BY m`,
          [`${anio}-01-01`],
        ),
        this.db.query<{ status: string; n: number }>(
          'SELECT status, count(*)::int AS n FROM reservations GROUP BY status',
        ),
      ],
    );

    const total = habitaciones.rows[0]?.n ?? 0;
    const h = hoyRes.rows[0];
    const reservasPorEstado = Object.fromEntries(
      ESTADOS_RESERVA.map((e) => [e, 0]),
    ) as Record<string, number>;
    for (const { status, n } of estados.rows) reservasPorEstado[status] = n;

    return {
      hoy: {
        fecha: hoy,
        habitaciones: total,
        ocupadas: h.ocupadas,
        porcentaje: porcentaje(h.ocupadas, total),
        llegadas: h.llegadas,
        salidas: h.salidas,
        existenciasBajas: h.bajas,
      },
      ocupacionDiaria: diaria.rows.map((d) => ({
        ...d,
        porcentaje: porcentaje(d.ocupadas, total),
      })),
      ingresosPorMes: ingresos.rows.map((m) => ({
        ...m,
        total:
          Math.round((m.hospedaje + m.consumos + m.cancelaciones) * 100) / 100,
      })),
      reservasPorEstado,
    };
  }
}
