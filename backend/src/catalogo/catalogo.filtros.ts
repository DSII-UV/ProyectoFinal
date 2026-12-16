import { BadRequestException } from '@nestjs/common';

/** Filtros del catálogo (RF-01). Todos son opcionales. */
export interface FiltrosCatalogo {
  huespedes?: number;
  tipoId?: number;
  precioMin?: number;
  precioMax?: number;
  llegada?: string; // AAAA-MM-DD
  salida?: string; // AAAA-MM-DD
}

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const MS_POR_DIA = 24 * 60 * 60 * 1000;

/** Devuelve el valor como texto, undefined si no vino, o 400 si es un objeto. */
function texto(nombre: string, valor: unknown): string | undefined {
  if (Array.isArray(valor)) valor = valor[0]; // ?a=1&a=2 → toma el primero
  if (valor === undefined || valor === null || valor === '') return undefined;
  if (typeof valor === 'string' || typeof valor === 'number') {
    return String(valor);
  }
  throw new BadRequestException(`${nombre} tiene un formato inválido`);
}

function entero(nombre: string, valor: unknown, min: number) {
  const t = texto(nombre, valor);
  if (t === undefined) return undefined;
  const n = Number(t);
  if (!Number.isInteger(n) || n < min) {
    throw new BadRequestException(`${nombre} debe ser un entero ≥ ${min}`);
  }
  return n;
}

function precio(nombre: string, valor: unknown) {
  const t = texto(nombre, valor);
  if (t === undefined) return undefined;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0) {
    throw new BadRequestException(`${nombre} debe ser un número ≥ 0`);
  }
  return n;
}

function fecha(nombre: string, valor: unknown) {
  const t = texto(nombre, valor);
  if (t === undefined) return undefined;
  const d = new Date(`${t}T00:00:00Z`);
  // El segundo chequeo descarta fechas como 2026-02-31 que Date "corrige".
  if (
    !FECHA.test(t) ||
    isNaN(d.getTime()) ||
    d.toISOString().slice(0, 10) !== t
  ) {
    throw new BadRequestException(`${nombre} debe tener formato AAAA-MM-DD`);
  }
  return t;
}

/**
 * Fecha de hoy en Colombia (UTC-5) como AAAA-MM-DD. Con la fecha UTC, desde
 * las 7 p. m. el servidor creería que ya es mañana y rechazaría llegar hoy.
 */
export function hoyColombia(ahora = new Date()): string {
  return new Date(ahora.getTime() - 5 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

/** Número de noches entre dos fechas AAAA-MM-DD. */
export function noches(llegada: string, salida: string): number {
  const a = Date.parse(`${llegada}T00:00:00Z`);
  const b = Date.parse(`${salida}T00:00:00Z`);
  return Math.round((b - a) / MS_POR_DIA);
}

/**
 * Convierte los query params (?huespedes=2&precioMax=300000...) en filtros
 * validados. Lanza 400 si algún valor no tiene sentido.
 */
export function parseFiltros(
  query: Record<string, unknown>,
  hoy: string = hoyColombia(),
): FiltrosCatalogo {
  const filtros: FiltrosCatalogo = {
    huespedes: entero('huespedes', query.huespedes, 1),
    tipoId: entero('tipoId', query.tipoId, 1),
    precioMin: precio('precioMin', query.precioMin),
    precioMax: precio('precioMax', query.precioMax),
    llegada: fecha('llegada', query.llegada),
    salida: fecha('salida', query.salida),
  };

  if (
    filtros.precioMin !== undefined &&
    filtros.precioMax !== undefined &&
    filtros.precioMin > filtros.precioMax
  ) {
    throw new BadRequestException('precioMin no puede ser mayor que precioMax');
  }

  const { llegada, salida } = filtros;
  if ((llegada === undefined) !== (salida === undefined)) {
    throw new BadRequestException('Indica llegada y salida juntas');
  }
  if (llegada !== undefined && salida !== undefined) {
    if (llegada < hoy) {
      throw new BadRequestException('La llegada no puede ser en el pasado');
    }
    if (noches(llegada, salida) < 1) {
      throw new BadRequestException('La salida debe ser después de la llegada');
    }
  }
  return filtros;
}
