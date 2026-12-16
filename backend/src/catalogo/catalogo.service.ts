import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { sqlReservaQueSeCruza } from '../disponibilidad/reservas-lectura.service';
import { FiltrosCatalogo, noches } from './catalogo.filtros';

/** Fila tal como sale de PostgreSQL (NUMERIC y COUNT llegan como texto). */
interface TipoRow {
  id: number;
  name: string;
  description: string;
  capacity: number;
  nightly_rate: string;
  amenities: string[];
  images: string[];
  habitaciones_libres: string;
}

/** Lo que recibe el frontend. */
export interface TipoCatalogo {
  id: number;
  nombre: string;
  descripcion: string;
  capacidad: number;
  tarifa: number;
  amenidades: string[];
  imagenes: string[];
  habitacionesLibres: number;
  noches?: number;
  subtotal?: number; // noches × tarifa (sin recargo de temporada, eso es RF-03)
}

/** Una habitación cuenta como libre si no está en mantenimiento y, cuando hay
 * fechas, no tiene una reserva activa que se cruce con ellas (RF-02). */
const selectBase = (libre: string) => `
  SELECT t.id, t.name, t.description, t.capacity, t.nightly_rate,
         t.amenities, t.images,
         COUNT(r.id) FILTER (WHERE ${libre}) AS habitaciones_libres
  FROM room_types t
  LEFT JOIN rooms r ON r.type_id = t.id`;

const NO_MANTENIMIENTO = `r.status <> 'EN_MANTENIMIENTO'`;

@Injectable()
export class CatalogoService {
  constructor(private readonly db: DatabaseService) {}

  /**
   * Lista los tipos de habitación que cumplen los filtros.
   * Una habitación en mantenimiento nunca cuenta como libre (RF-04).
   * Con fechas, solo aparecen tipos con al menos una habitación libre, y no
   * cuentan las habitaciones con una reserva activa en [llegada, salida).
   */
  async listar(filtros: FiltrosCatalogo = {}): Promise<TipoCatalogo[]> {
    const condiciones: string[] = [];
    const params: unknown[] = [];
    const agregar = (sql: string, valor: unknown) => {
      params.push(valor);
      condiciones.push(sql.replace('?', `$${params.length}`));
    };

    if (filtros.huespedes !== undefined)
      agregar('t.capacity >= ?', filtros.huespedes);
    if (filtros.tipoId !== undefined) agregar('t.id = ?', filtros.tipoId);
    if (filtros.precioMin !== undefined)
      agregar('t.nightly_rate >= ?', filtros.precioMin);
    if (filtros.precioMax !== undefined)
      agregar('t.nightly_rate <= ?', filtros.precioMax);

    let libre = NO_MANTENIMIENTO;
    const conFechas = Boolean(filtros.llegada && filtros.salida);
    if (conFechas) {
      params.push(filtros.llegada, filtros.salida);
      const pLlegada = `$${params.length - 1}`;
      const pSalida = `$${params.length}`;
      libre += ` AND NOT ${sqlReservaQueSeCruza('r', pLlegada, pSalida)}`;
    }

    const where = condiciones.length
      ? `WHERE ${condiciones.join(' AND ')}`
      : '';
    const having = conFechas
      ? `HAVING COUNT(r.id) FILTER (WHERE ${libre}) > 0`
      : '';

    const { rows } = await this.db.query<TipoRow>(
      `${selectBase(libre)} ${where} GROUP BY t.id ${having} ORDER BY t.nightly_rate, t.id`,
      params,
    );

    const n =
      filtros.llegada && filtros.salida
        ? noches(filtros.llegada, filtros.salida)
        : undefined;
    return rows.map((row) => aCatalogo(row, n));
  }

  async detalle(id: number): Promise<TipoCatalogo> {
    const { rows } = await this.db.query<TipoRow>(
      `${selectBase(NO_MANTENIMIENTO)} WHERE t.id = $1 GROUP BY t.id`,
      [id],
    );
    if (!rows[0]) {
      throw new NotFoundException(`No existe el tipo de habitación ${id}`);
    }
    return aCatalogo(rows[0]);
  }
}

export function aCatalogo(row: TipoRow, n?: number): TipoCatalogo {
  const tarifa = Number(row.nightly_rate);
  const tipo: TipoCatalogo = {
    id: row.id,
    nombre: row.name,
    descripcion: row.description,
    capacidad: row.capacity,
    tarifa,
    amenidades: row.amenities ?? [],
    imagenes: row.images ?? [],
    habitacionesLibres: Number(row.habitaciones_libres),
  };
  if (n !== undefined) {
    tipo.noches = n;
    tipo.subtotal = n * tarifa;
  }
  return tipo;
}
