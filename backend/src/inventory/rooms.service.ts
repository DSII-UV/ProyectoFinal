import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { ESTADOS_HABITACION, EstadoHabitacion, Room } from './inventory.types';
import { codigoPg, entero, registro, texto } from './validation';

const SELECT = `SELECT r.id, r.number, r.floor, r.type_id, t.name AS type_name, r.status
  FROM rooms r JOIN room_types t ON t.id = r.type_id`;

function estado(valor: unknown): EstadoHabitacion {
  if (
    typeof valor !== 'string' ||
    !(ESTADOS_HABITACION as readonly string[]).includes(valor)
  ) {
    throw new BadRequestException(
      `status debe ser uno de: ${ESTADOS_HABITACION.join(', ')}`,
    );
  }
  return valor as EstadoHabitacion;
}

@Injectable()
export class RoomsService {
  constructor(private readonly db: DatabaseService) {}

  async findAll(status?: string): Promise<Room[]> {
    if (status === undefined) {
      const { rows } = await this.db.query<Room>(`${SELECT} ORDER BY r.number`);
      return rows;
    }
    const { rows } = await this.db.query<Room>(
      `${SELECT} WHERE r.status = $1 ORDER BY r.number`,
      [estado(status)],
    );
    return rows;
  }

  async findOne(id: number): Promise<Room> {
    const { rows } = await this.db.query<Room>(`${SELECT} WHERE r.id = $1`, [
      id,
    ]);
    if (!rows[0]) throw new NotFoundException('Habitación no existe');
    return rows[0];
  }

  async create(body: unknown): Promise<Room> {
    const b = registro(body);
    try {
      const { rows } = await this.db.query<{ id: number }>(
        `INSERT INTO rooms (number, floor, type_id, status)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [
          texto(b.number, 'number', 10),
          entero(b.floor, 'floor', 0),
          entero(b.type_id, 'type_id'),
          b.status === undefined ? 'DISPONIBLE' : estado(b.status),
        ],
      );
      return this.findOne(rows[0].id);
    } catch (error) {
      this.traducir(error);
    }
  }

  async update(id: number, body: unknown): Promise<Room> {
    const actual = await this.findOne(id);
    const b = registro(body);
    try {
      await this.db.query(
        `UPDATE rooms SET number = $1, floor = $2, type_id = $3, status = $4 WHERE id = $5`,
        [
          b.number === undefined
            ? actual.number
            : texto(b.number, 'number', 10),
          b.floor === undefined ? actual.floor : entero(b.floor, 'floor', 0),
          b.type_id === undefined
            ? actual.type_id
            : entero(b.type_id, 'type_id'),
          b.status === undefined ? actual.status : estado(b.status),
          id,
        ],
      );
      return this.findOne(id);
    } catch (error) {
      this.traducir(error);
    }
  }

  async setStatus(id: number, body: unknown): Promise<Room> {
    await this.findOne(id);
    await this.db.query('UPDATE rooms SET status = $1 WHERE id = $2', [
      estado(registro(body).status),
      id,
    ]);
    return this.findOne(id);
  }

  async remove(id: number): Promise<void> {
    try {
      const { rowCount } = await this.db.query(
        'DELETE FROM rooms WHERE id = $1',
        [id],
      );
      if (!rowCount) throw new NotFoundException('Habitación no existe');
    } catch (error) {
      if (codigoPg(error) === '23503') {
        throw new ConflictException('No se puede eliminar: tiene reservas');
      }
      throw error;
    }
  }

  private traducir(error: unknown): never {
    if (codigoPg(error) === '23505') {
      throw new ConflictException('Ya existe una habitación con ese número');
    }
    if (codigoPg(error) === '23503') {
      throw new BadRequestException('El tipo de habitación no existe');
    }
    throw error;
  }
}
