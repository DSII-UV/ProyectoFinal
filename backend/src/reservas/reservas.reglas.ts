import { BadRequestException, ConflictException } from '@nestjs/common';
import { randomInt } from 'crypto';
import { ESTADOS_RESERVA, EstadoReserva } from './reservas.types';

export const MAX_NOCHES = 30;
/** Hora de check-in del hotel, en hora de Colombia (UTC-5, sin horario de verano). */
export const HORA_CHECK_IN = '15:00:00-05:00';
export const HORAS_SIN_CARGO = 48;

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Fecha de hoy en Colombia (AAAA-MM-DD). */
export function hoyColombia(ahora: Date = new Date()): string {
  return new Date(ahora.getTime() - 5 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

function fecha(valor: unknown, campo: string): string {
  if (typeof valor !== 'string' || !FECHA.test(valor)) {
    throw new BadRequestException(`${campo} debe tener formato AAAA-MM-DD`);
  }
  const d = new Date(`${valor}T00:00:00Z`);
  // Descarta fechas como 2026-02-31 que Date "corrige" a marzo.
  if (isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== valor) {
    throw new BadRequestException(`${campo} no es una fecha válida`);
  }
  return valor;
}

function enteroPositivo(valor: unknown, campo: string): number {
  if (typeof valor !== 'number' || !Number.isInteger(valor) || valor < 1) {
    throw new BadRequestException(`${campo} debe ser un entero mayor que 0`);
  }
  return valor;
}

function opcionalEntero(valor: unknown, campo: string): number | undefined {
  return valor === undefined ? undefined : enteroPositivo(valor, campo);
}

function textoOpcional(valor: unknown, campo: string, max: number) {
  if (valor === undefined) return undefined;
  if (typeof valor !== 'string' || !valor.trim() || valor.trim().length > max) {
    throw new BadRequestException(
      `${campo} es inválido (máximo ${max} caracteres)`,
    );
  }
  return valor.trim();
}

export interface SolicitudReserva {
  habitacionId?: number;
  tipoId?: number;
  llegada: string;
  salida: string;
  huespedes: number;
  nombreHuesped?: string;
  emailHuesped?: string;
}

/**
 * Valida el cuerpo de POST /reservas.
 * Se reserva una habitación concreta (habitacionId) o un tipo (tipoId) y el
 * sistema asigna una habitación libre de ese tipo.
 */
export function validarSolicitud(
  body: unknown,
  hoy: string = hoyColombia(),
): SolicitudReserva {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new BadRequestException('El cuerpo debe ser un objeto JSON');
  }
  const b = body as Record<string, unknown>;

  const habitacionId = opcionalEntero(b.habitacionId, 'habitacionId');
  const tipoId = opcionalEntero(b.tipoId, 'tipoId');
  if ((habitacionId === undefined) === (tipoId === undefined)) {
    throw new BadRequestException('Indica habitacionId o tipoId (solo uno)');
  }

  const llegada = fecha(b.llegada, 'llegada');
  const salida = fecha(b.salida, 'salida');
  if (llegada < hoy) {
    throw new BadRequestException('La llegada no puede ser en el pasado');
  }
  if (salida <= llegada) {
    throw new BadRequestException('La salida debe ser después de la llegada');
  }
  const noches =
    (Date.parse(`${salida}T00:00:00Z`) - Date.parse(`${llegada}T00:00:00Z`)) /
    (24 * 60 * 60 * 1000);
  if (noches > MAX_NOCHES) {
    throw new BadRequestException(`Máximo ${MAX_NOCHES} noches por reserva`);
  }

  const emailHuesped = textoOpcional(b.emailHuesped, 'emailHuesped', 120);
  if (emailHuesped !== undefined && !EMAIL.test(emailHuesped)) {
    throw new BadRequestException('emailHuesped no es un correo válido');
  }

  return {
    habitacionId,
    tipoId,
    llegada,
    salida,
    huespedes: enteroPositivo(b.huespedes, 'huespedes'),
    nombreHuesped: textoOpcional(b.nombreHuesped, 'nombreHuesped', 100),
    emailHuesped,
  };
}

/**
 * Ciclo de vida de una reserva:
 *   PENDIENTE ─► CONFIRMADA ─► EN_CURSO ─► FINALIZADA
 *       └────────────┴─► CANCELADA
 * EN_CURSO (check-in) y FINALIZADA (check-out) los usa Recepción (RF-06).
 */
const TRANSICIONES: Record<EstadoReserva, readonly EstadoReserva[]> = {
  PENDIENTE: ['CONFIRMADA', 'CANCELADA'],
  CONFIRMADA: ['EN_CURSO', 'CANCELADA'],
  EN_CURSO: ['FINALIZADA'],
  FINALIZADA: [],
  CANCELADA: [],
};

export function validarEstado(valor: unknown): EstadoReserva {
  if (
    typeof valor !== 'string' ||
    !(ESTADOS_RESERVA as readonly string[]).includes(valor)
  ) {
    throw new BadRequestException(
      `estado debe ser uno de: ${ESTADOS_RESERVA.join(', ')}`,
    );
  }
  return valor as EstadoReserva;
}

export function validarTransicion(
  actual: EstadoReserva,
  nuevo: EstadoReserva,
): void {
  if (!TRANSICIONES[actual].includes(nuevo)) {
    throw new ConflictException(
      `Una reserva ${actual} no puede pasar a ${nuevo}`,
    );
  }
}

/**
 * Cancelación sin cargo hasta 48 h antes del check-in (15:00 del día de llegada).
 * Después de ese plazo se cobra la primera noche.
 */
export function cargoCancelacion(
  llegada: string,
  precioPrimeraNoche: number,
  ahora: Date = new Date(),
): number {
  const checkIn = Date.parse(`${llegada}T${HORA_CHECK_IN}`);
  const limite = checkIn - HORAS_SIN_CARGO * 60 * 60 * 1000;
  return ahora.getTime() <= limite ? 0 : precioPrimeraNoche;
}

/** Sin 0/O ni 1/I/L para que el código se pueda dictar por teléfono. */
const ALFABETO = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/** Código de reserva, por ejemplo HB-7K3QX9. La base garantiza que sea único. */
export function generarCodigo(aleatorio: (max: number) => number = randomInt) {
  let codigo = 'HB-';
  for (let i = 0; i < 6; i++) codigo += ALFABETO[aleatorio(ALFABETO.length)];
  return codigo;
}
