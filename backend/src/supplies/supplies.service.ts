import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { codigoPg, entero, registro, texto } from '../inventory/validation';

const CATEGORIAS = ['TOALLAS', 'KITS', 'MINIBAR'] as const;

function precio(valor: unknown): number {
  if (typeof valor !== 'number' || !Number.isFinite(valor) || valor < 0) {
    throw new BadRequestException('unit_price debe ser un número >= 0');
  }
  return valor;
}

function filtro(valor: string | undefined, campo: string): number | null {
  if (valor === undefined) return null;
  const n = Number(valor);
  if (!Number.isInteger(n) || n < 1) {
    throw new BadRequestException(`${campo} debe ser un entero >= 1`);
  }
  return n;
}

@Injectable()
export class SuppliesService {
  constructor(private readonly db: DatabaseService) {}

  async items() {
    const { rows } = await this.db.query(
      `SELECT id, name, category, unit_price::float8 AS unit_price
       FROM items ORDER BY category, name`,
    );
    return rows;
  }

  async createItem(body: unknown) {
    const b = registro(body);
    const categoria = b.category;
    if (
      typeof categoria !== 'string' ||
      !(CATEGORIAS as readonly string[]).includes(categoria)
    ) {
      throw new BadRequestException(
        `category debe ser una de: ${CATEGORIAS.join(', ')}`,
      );
    }
    try {
      const { rows } = await this.db.query(
        `INSERT INTO items (name, category, unit_price) VALUES ($1, $2, $3)
         RETURNING id, name, category, unit_price::float8 AS unit_price`,
        [
          texto(b.name, 'name', 60),
          categoria,
          b.unit_price === undefined ? 0 : precio(b.unit_price),
        ],
      );
      return rows[0];
    } catch (error) {
      if (codigoPg(error) === '23505') {
        throw new ConflictException('Ya existe un artículo con ese nombre');
      }
      throw error;
    }
  }

  async stockOfRoom(roomId: number) {
    const sala = await this.db.query('SELECT 1 FROM rooms WHERE id = $1', [
      roomId,
    ]);
    if (!sala.rows[0]) throw new NotFoundException('Habitación no existe');
    const { rows } = await this.db.query(
      `SELECT s.item_id, i.name, i.category, s.quantity, s.min_quantity
       FROM room_stock s JOIN items i ON i.id = s.item_id
       WHERE s.room_id = $1 ORDER BY i.category, i.name`,
      [roomId],
    );
    return rows;
  }

  async setStock(roomId: number, itemId: number, body: unknown) {
    const b = registro(body);
    try {
      const { rows } = await this.db.query(
        `INSERT INTO room_stock (room_id, item_id, quantity, min_quantity)
         VALUES ($1, $2, $3, COALESCE($4::int, 0))
         ON CONFLICT (room_id, item_id) DO UPDATE
           SET quantity = EXCLUDED.quantity,
               min_quantity = COALESCE($4::int, room_stock.min_quantity)
         RETURNING room_id, item_id, quantity, min_quantity`,
        [
          roomId,
          itemId,
          entero(b.quantity, 'quantity', 0),
          b.min_quantity === undefined
            ? null
            : entero(b.min_quantity, 'min_quantity', 0),
        ],
      );
      return rows[0];
    } catch (error) {
      if (codigoPg(error) === '23503') {
        throw new BadRequestException('La habitación o el artículo no existe');
      }
      throw error;
    }
  }

  async lowStock() {
    const { rows } = await this.db.query(
      `SELECT r.id AS room_id, r.number AS room_number, i.id AS item_id,
              i.name AS item_name, s.quantity, s.min_quantity
       FROM room_stock s
       JOIN rooms r ON r.id = s.room_id
       JOIN items i ON i.id = s.item_id
       WHERE s.quantity <= s.min_quantity
       ORDER BY r.number, i.name`,
    );
    return rows;
  }

  async consume(body: unknown) {
    const b = registro(body);
    const params = [
      entero(b.room_id, 'room_id'),
      entero(b.item_id, 'item_id'),
      entero(b.quantity, 'quantity'),
      b.reservation_id === undefined
        ? null
        : entero(b.reservation_id, 'reservation_id'),
    ];
    const { rows } = await this.db.query(
      `WITH descuento AS (
         UPDATE room_stock SET quantity = quantity - $3::int
         WHERE room_id = $1 AND item_id = $2 AND quantity >= $3::int
           AND item_id IN (SELECT id FROM items WHERE category = 'MINIBAR')
         RETURNING room_id, item_id
       )
       INSERT INTO consumptions (room_id, item_id, reservation_id, quantity, unit_price, total)
       SELECT d.room_id, d.item_id, $4::int, $3::int, i.unit_price, i.unit_price * $3::int
       FROM descuento d JOIN items i ON i.id = d.item_id
       RETURNING id, room_id, item_id, reservation_id, quantity,
                 unit_price::float8 AS unit_price, total::float8 AS total, created_at`,
      params,
    );
    if (!rows[0]) {
      throw new ConflictException(
        'Existencias insuficientes o el artículo no es de minibar',
      );
    }
    return rows[0];
  }

  async consumptions(roomId?: string, reservationId?: string) {
    const { rows } = await this.db.query<{ total: number }>(
      `SELECT c.id, c.room_id, r.number AS room_number, i.name AS item_name,
              c.reservation_id, c.quantity, c.unit_price::float8 AS unit_price,
              c.total::float8 AS total, c.created_at
       FROM consumptions c
       JOIN rooms r ON r.id = c.room_id
       JOIN items i ON i.id = c.item_id
       WHERE ($1::int IS NULL OR c.room_id = $1)
         AND ($2::int IS NULL OR c.reservation_id = $2)
       ORDER BY c.created_at, c.id`,
      [filtro(roomId, 'room_id'), filtro(reservationId, 'reservation_id')],
    );
    const total = rows.reduce((suma, fila) => suma + fila.total, 0);
    return { items: rows, total: Math.round(total * 100) / 100 };
  }
}
