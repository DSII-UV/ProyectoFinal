import { Reserva } from '../reservas/reservas.types';

export interface ConsumoCuenta {
  producto: string;
  cantidad: number;
  precioUnitario: number;
  total: number;
  fecha: Date;
}

export interface Cuenta {
  reserva: Reserva;
  hospedaje: number;
  consumos: ConsumoCuenta[];
  totalConsumos: number;
  cargoCancelacion: number;
  total: number;
  generadaEn: string;
}
