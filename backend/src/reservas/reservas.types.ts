export const ESTADOS_RESERVA = [
  'PENDIENTE',
  'CONFIRMADA',
  'EN_CURSO',
  'FINALIZADA',
  'CANCELADA',
] as const;
export type EstadoReserva = (typeof ESTADOS_RESERVA)[number];

/** Estados que ocupan la habitación en sus fechas (bloquean otras reservas). */
export const ESTADOS_ACTIVOS: readonly EstadoReserva[] = [
  'PENDIENTE',
  'CONFIRMADA',
  'EN_CURSO',
];

/** Lo que devuelve la API. */
export interface Reserva {
  id: number;
  codigo: string;
  habitacion: { id: number; numero: string; tipo: string };
  huesped: { nombre: string; email: string };
  huespedes: number;
  llegada: string; // AAAA-MM-DD
  salida: string; // AAAA-MM-DD
  noches: number;
  nochesTemporadaAlta: number;
  tarifa: number;
  total: number;
  cargoCancelacion: number;
  estado: EstadoReserva;
  creadaEn: string;
}
