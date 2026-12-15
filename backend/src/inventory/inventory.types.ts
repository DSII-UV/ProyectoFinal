export const ESTADOS_HABITACION = [
  'DISPONIBLE',
  'OCUPADA',
  'EN_LIMPIEZA',
  'EN_MANTENIMIENTO',
] as const;
export type EstadoHabitacion = (typeof ESTADOS_HABITACION)[number];

export interface RoomType {
  id: number;
  name: string;
  description: string;
  capacity: number;
  nightly_rate: number;
  amenities: string[];
  images: string[];
}

export interface Room {
  id: number;
  number: string;
  floor: number;
  type_id: number;
  type_name: string;
  status: EstadoHabitacion;
}
