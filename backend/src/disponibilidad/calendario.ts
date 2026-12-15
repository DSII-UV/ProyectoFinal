import { BadRequestException } from '@nestjs/common';
import { ReservaActiva } from './reservas-lectura.service';

/** Estado de una habitación en un día del calendario. */
export type EstadoDia = 'LIBRE' | 'RESERVADA' | 'OCUPADA' | 'MANTENIMIENTO';

export interface HabitacionBase {
  id: number;
  numero: string;
  piso: number;
  tipo: string;
  estado: string; // estado operativo actual (RF-04)
}

export interface FilaCalendario extends HabitacionBase {
  dias: EstadoDia[]; // un estado por cada día del mes
}

export interface OcupacionDia {
  fecha: string;
  ocupadas: number; // RESERVADA + OCUPADA
  total: number; // habitaciones que se pueden vender ese día (sin mantenimiento)
  porcentaje: number;
}

export interface Calendario {
  mes: string; // AAAA-MM
  dias: string[]; // AAAA-MM-DD
  habitaciones: FilaCalendario[];
  ocupacion: OcupacionDia[];
}

const MES = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Valida ?mes=AAAA-MM. Sin valor, usa el mes de `hoy`. */
export function parseMes(valor: unknown, hoy: string): string {
  if (valor === undefined || valor === '') return hoy.slice(0, 7);
  if (typeof valor !== 'string' || !MES.test(valor)) {
    throw new BadRequestException('mes debe tener formato AAAA-MM');
  }
  return valor;
}

/** Suma días a una fecha AAAA-MM-DD (en UTC para no sufrir con husos horarios). */
export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Primer día del mes y primer día del mes siguiente: el rango [inicio, fin). */
export function rangoDelMes(mes: string): { inicio: string; fin: string } {
  const [anio, m] = mes.split('-').map(Number);
  const fin = new Date(Date.UTC(anio, m, 1)).toISOString().slice(0, 10);
  return { inicio: `${mes}-01`, fin };
}

export function diasDelMes(mes: string): string[] {
  const { inicio, fin } = rangoDelMes(mes);
  const dias: string[] = [];
  for (let d = inicio; d < fin; d = sumarDias(d, 1)) dias.push(d);
  return dias;
}

/**
 * Arma la matriz habitaciones × días.
 * Reglas, en orden de prioridad para cada día:
 *  1. Reserva EN_CURSO que cubre el día            → OCUPADA
 *  2. Reserva PENDIENTE o CONFIRMADA que lo cubre  → RESERVADA
 *  3. Habitación en mantenimiento y día ≥ hoy      → MANTENIMIENTO
 *     (el estado operativo es el de hoy; no se pinta hacia el pasado)
 *  4. Si no                                         → LIBRE
 * Una reserva cubre el día d si check_in ≤ d < check_out.
 */
export function construirCalendario(
  mes: string,
  habitaciones: HabitacionBase[],
  reservas: ReservaActiva[],
  hoy: string,
): Calendario {
  const dias = diasDelMes(mes);

  const porHabitacion = new Map<number, ReservaActiva[]>();
  for (const r of reservas) {
    const lista = porHabitacion.get(r.roomId) ?? [];
    lista.push(r);
    porHabitacion.set(r.roomId, lista);
  }

  const filas: FilaCalendario[] = habitaciones.map((h) => {
    const suyas = porHabitacion.get(h.id) ?? [];
    const estados = dias.map((dia): EstadoDia => {
      const reserva = suyas.find((r) => r.checkIn <= dia && dia < r.checkOut);
      if (reserva?.estado === 'EN_CURSO') return 'OCUPADA';
      if (reserva) return 'RESERVADA';
      if (h.estado === 'EN_MANTENIMIENTO' && dia >= hoy) return 'MANTENIMIENTO';
      return 'LIBRE';
    });
    return { ...h, dias: estados };
  });

  const ocupacion = dias.map((fecha, i): OcupacionDia => {
    let ocupadas = 0;
    let total = 0;
    for (const fila of filas) {
      const estado = fila.dias[i];
      if (estado === 'MANTENIMIENTO') continue;
      total++;
      if (estado === 'RESERVADA' || estado === 'OCUPADA') ocupadas++;
    }
    const porcentaje = total ? Math.round((ocupadas / total) * 100) : 0;
    return { fecha, ocupadas, total, porcentaje };
  });

  return { mes, dias, habitaciones: filas, ocupacion };
}
