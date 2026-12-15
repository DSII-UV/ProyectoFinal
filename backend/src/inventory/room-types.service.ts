import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { RoomType } from './inventory.types';
import {
  codigoPg,
  entero,
  listaTextos,
  numeroPositivo,
  registro,
  texto,
} from './validation';

const COLUMNAS =
  'id, name, description, capacity, nightly_rate::float8 AS nightly_rate, amenities, images';

@Injectable()
export class RoomTypesService {
  constructor(private readonly db: DatabaseService) {}

  async findAll(): Promise<RoomType[]> {
    const { rows } = await this.db.query<RoomType>(
      `SELECT ${COLUMNAS} FROM room_types ORDER BY id`,
    );
    return rows;
  }

  async findOne(id: number): Promise<RoomType> {
    const { rows } = await this.db.query<RoomType>(
      `SELECT ${COLUMNAS} FROM room_types WHERE id = $1`,
      [id],
    );
    if (!rows[0]) throw new NotFoundException('Tipo de habitación no existe');
    return rows[0];
  }

  async create(body: unknown): Promise<RoomType> {
    const b = registro(body);
    try {
      const { rows } = await this.db.query<RoomType>(
        `INSERT INTO room_types (name, description, capacity, nightly_rate, amenities, images)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${COLUMNAS}`,
        [
          texto(b.name, 'name', 50),
          b.description === undefined
            ? ''
            : texto(b.description, 'description', 500),
          entero(b.capacity, 'capacity'),
          numeroPositivo(b.nightly_rate, 'nightly_rate'),
          listaTextos(b.amenities, 'amenities'),
          listaTextos(b.images, 'images'),
        ],
      );
      return rows[0];
    } catch (error) {
      if (codigoPg(error) === '23505') {
        throw new ConflictException('Ya existe un tipo con ese nombre');
      }
      throw error;
    }
  }

  async update(id: number, body: unknown): Promise<RoomType> {
    const actual = await this.findOne(id);
    const b = registro(body);
    try {
      const { rows } = await this.db.query<RoomType>(
        `UPDATE room_types SET name = $1, description = $2, capacity = $3,
           nightly_rate = $4, amenities = $5, images = $6
         WHERE id = $7 RETURNING ${COLUMNAS}`,
        [
          b.name === undefined ? actual.name : texto(b.name, 'name', 50),
          b.description === undefined
            ? actual.description
            : texto(b.description, 'description', 500),
          b.capacity === undefined
            ? actual.capacity
            : entero(b.capacity, 'capacity'),
          b.nightly_rate === undefined
            ? actual.nightly_rate
            : numeroPositivo(b.nightly_rate, 'nightly_rate'),
          b.amenities === undefined
            ? actual.amenities
            : listaTextos(b.amenities, 'amenities'),
          b.images === undefined
            ? actual.images
            : listaTextos(b.images, 'images'),
          id,
        ],
      );
      return rows[0];
    } catch (error) {
      if (codigoPg(error) === '23505') {
        throw new ConflictException('Ya existe un tipo con ese nombre');
      }
      throw error;
    }
  }

  async remove(id: number): Promise<void> {
    try {
      const { rowCount } = await this.db.query(
        'DELETE FROM room_types WHERE id = $1',
        [id],
      );
      if (!rowCount)
        throw new NotFoundException('Tipo de habitación no existe');
    } catch (error) {
      if (codigoPg(error) === '23503') {
        throw new ConflictException('No se puede eliminar: tiene habitaciones');
      }
      throw error;
    }
  }
}
