import { BadRequestException, Injectable } from '@nestjs/common';
import { FiltrosCatalogo, noches } from '../catalogo/catalogo.filtros';
import { DatabaseService } from '../database/database.service';
import {
  Calendario,
  HabitacionBase,
  construirCalendario,
  rangoDelMes,
} from './calendario';
import {
  ReservasLecturaService,
  sqlReservaQueSeCruza,
} from './reservas-lectura.service';

interface LibreRow {
  id: number;
  number: string;
  floor: number;
  type_id: number;
  type_name: string;
  capacity: number;
  nightly_rate: string;
}

export interface HabitacionLibre {
  id: number;
  numero: string;
  piso: number;
  tipoId: number;
  tipo: string;
  capacidad: number;
  tarifa: number;
  noches: number;
  subtotal: number; // noches × tarifa, sin recargo de temporada (RF-03)
}

@Injectable()
export class DisponibilidadService {
  constructor(
    private readonly db: DatabaseService,
    private readonly reservas: ReservasLecturaService,
  ) {}

  /**
   * RF-02: habitaciones concretas libres en [llegada, salida).
   * Libre = no está en mantenimiento y no tiene una reserva activa que se cruce.
   */
  async libres(filtros: FiltrosCatalogo): Promise<HabitacionLibre[]> {
    const { llegada, salida } = filtros;
    if (!llegada || !salida) {
      throw new BadRequestException('Indica llegada y salida');
    }

    const params: unknown[] = [];
    const agregar = (valor: unknown) => {
      params.push(valor);
      return `$${params.length}`;
    };
    const pLlegada = agregar(llegada);
    const pSalida = agregar(salida);
    const condiciones = [
      `r.status <> 'EN_MANTENIMIENTO'`,
      `NOT ${sqlReservaQueSeCruza('r', pLlegada, pSalida)}`,
    ];
    if (filtros.tipoId !== undefined) {
      condiciones.push(`t.id = ${agregar(filtros.tipoId)}`);
    }
    if (filtros.huespedes !== undefined) {
      condiciones.push(`t.capacity >= ${agregar(filtros.huespedes)}`);
    }

    const { rows } = await this.db.query<LibreRow>(
      `SELECT r.id, r.number, r.floor, t.id AS type_id, t.name AS type_name,
              t.capacity, t.nightly_rate
       FROM rooms r JOIN room_types t ON t.id = r.type_id
       WHERE ${condiciones.join(' AND ')}
       ORDER BY r.number`,
      params,
    );

    const n = noches(llegada, salida);
    return rows.map((row) => {
      const tarifa = Number(row.nightly_rate);
      return {
        id: row.id,
        numero: row.number,
        piso: row.floor,
        tipoId: row.type_id,
        tipo: row.type_name,
        capacidad: row.capacity,
        tarifa,
        noches: n,
        subtotal: n * tarifa,
      };
    });
  }

  /** RF-02: calendario mensual de ocupación para recepción. */
  async calendario(mes: string, hoy: string): Promise<Calendario> {
    const { inicio, fin } = rangoDelMes(mes);
    const { rows } = await this.db.query<HabitacionBase>(
      `SELECT r.id, r.number AS numero, r.floor AS piso, t.name AS tipo,
              r.status AS estado
       FROM rooms r JOIN room_types t ON t.id = r.type_id
       ORDER BY r.number`,
    );
    const reservas = await this.reservas.activasEntre(inicio, fin);
    return construirCalendario(mes, rows, reservas, hoy);
  }
}
