import { BadRequestException } from '@nestjs/common';
import {
  HabitacionBase,
  construirCalendario,
  diasDelMes,
  parseMes,
  rangoDelMes,
  sumarDias,
} from './calendario';
import { ReservaActiva } from './reservas-lectura.service';

describe('utilidades de fechas del calendario', () => {
  it('parseMes acepta AAAA-MM y por defecto usa el mes de hoy', () => {
    expect(parseMes('2027-02', '2026-12-14')).toBe('2027-02');
    expect(parseMes(undefined, '2026-12-14')).toBe('2026-12');
    expect(parseMes('', '2026-12-14')).toBe('2026-12');
  });

  it.each(['2026-13', '2026-1', 'diciembre', '2026-12-01', 202612])(
    'parseMes rechaza %p',
    (mes) => {
      expect(() => parseMes(mes, '2026-12-14')).toThrow(BadRequestException);
    },
  );

  it('sumarDias cruza meses y años', () => {
    expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01');
    expect(sumarDias('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('rangoDelMes devuelve [primer día, primer día del mes siguiente)', () => {
    expect(rangoDelMes('2026-12')).toEqual({
      inicio: '2026-12-01',
      fin: '2027-01-01',
    });
  });

  it('diasDelMes respeta la cantidad de días de cada mes', () => {
    expect(diasDelMes('2026-12')).toHaveLength(31);
    expect(diasDelMes('2026-11')).toHaveLength(30);
    expect(diasDelMes('2027-02')).toHaveLength(28);
    expect(diasDelMes('2028-02')).toHaveLength(29); // bisiesto
    expect(diasDelMes('2026-12')[0]).toBe('2026-12-01');
    expect(diasDelMes('2026-12')[30]).toBe('2026-12-31');
  });
});

describe('construirCalendario (RF-02)', () => {
  const hab = (id: number, estado = 'DISPONIBLE'): HabitacionBase => ({
    id,
    numero: String(100 + id),
    piso: 1,
    tipo: 'Sencilla',
    estado,
  });
  const reserva = (
    roomId: number,
    checkIn: string,
    checkOut: string,
    estado: ReservaActiva['estado'] = 'CONFIRMADA',
  ): ReservaActiva => ({ roomId, checkIn, checkOut, estado });

  const HOY = '2026-12-10';
  const dia = (n: number) => n - 1; // índice del día n del mes

  it('sin reservas todo está libre y la ocupación es 0 %', () => {
    const cal = construirCalendario('2026-12', [hab(1), hab(2)], [], HOY);
    expect(cal.mes).toBe('2026-12');
    expect(cal.dias).toHaveLength(31);
    expect(cal.habitaciones[0].dias.every((d) => d === 'LIBRE')).toBe(true);
    expect(cal.ocupacion[0]).toEqual({
      fecha: '2026-12-01',
      ocupadas: 0,
      total: 2,
      porcentaje: 0,
    });
  });

  it('una reserva ocupa desde la llegada hasta el día ANTES de la salida', () => {
    const cal = construirCalendario(
      '2026-12',
      [hab(1)],
      [reserva(1, '2026-12-20', '2026-12-23')],
      HOY,
    );
    const dias = cal.habitaciones[0].dias;
    expect(dias[dia(19)]).toBe('LIBRE');
    expect(dias[dia(20)]).toBe('RESERVADA');
    expect(dias[dia(22)]).toBe('RESERVADA');
    expect(dias[dia(23)]).toBe('LIBRE'); // día de salida: ya está libre
  });

  it('EN_CURSO se pinta como OCUPADA y PENDIENTE como RESERVADA', () => {
    const cal = construirCalendario(
      '2026-12',
      [hab(1), hab(2)],
      [
        reserva(1, '2026-12-09', '2026-12-12', 'EN_CURSO'),
        reserva(2, '2026-12-09', '2026-12-12', 'PENDIENTE'),
      ],
      HOY,
    );
    expect(cal.habitaciones[0].dias[dia(10)]).toBe('OCUPADA');
    expect(cal.habitaciones[1].dias[dia(10)]).toBe('RESERVADA');
  });

  it('una reserva que empieza el mes anterior o termina el siguiente se recorta', () => {
    const cal = construirCalendario(
      '2026-12',
      [hab(1)],
      [
        reserva(1, '2026-11-28', '2026-12-03'),
        reserva(1, '2026-12-30', '2027-01-04'),
      ],
      HOY,
    );
    const dias = cal.habitaciones[0].dias;
    expect(dias.slice(0, 3)).toEqual(['RESERVADA', 'RESERVADA', 'LIBRE']);
    expect(dias.slice(28)).toEqual(['LIBRE', 'RESERVADA', 'RESERVADA']);
  });

  it('mantenimiento se pinta desde hoy, no hacia el pasado, y no cuenta en el total', () => {
    const cal = construirCalendario(
      '2026-12',
      [hab(1, 'EN_MANTENIMIENTO'), hab(2)],
      [],
      HOY,
    );
    const dias = cal.habitaciones[0].dias;
    expect(dias[dia(9)]).toBe('LIBRE');
    expect(dias[dia(10)]).toBe('MANTENIMIENTO');
    expect(dias[dia(31)]).toBe('MANTENIMIENTO');
    expect(cal.ocupacion[dia(9)].total).toBe(2);
    expect(cal.ocupacion[dia(10)].total).toBe(1);
  });

  it('una reserva pesa más que el mantenimiento (la recepción debe verla)', () => {
    const cal = construirCalendario(
      '2026-12',
      [hab(1, 'EN_MANTENIMIENTO')],
      [reserva(1, '2026-12-15', '2026-12-16')],
      HOY,
    );
    expect(cal.habitaciones[0].dias[dia(15)]).toBe('RESERVADA');
  });

  it('calcula el porcentaje de ocupación por día', () => {
    const cal = construirCalendario(
      '2026-12',
      [hab(1), hab(2), hab(3)],
      [
        reserva(1, '2026-12-20', '2026-12-21'),
        reserva(2, '2026-12-20', '2026-12-21', 'EN_CURSO'),
      ],
      HOY,
    );
    expect(cal.ocupacion[dia(20)]).toEqual({
      fecha: '2026-12-20',
      ocupadas: 2,
      total: 3,
      porcentaje: 67,
    });
  });

  it('si todas están en mantenimiento el porcentaje es 0 (no divide por cero)', () => {
    const cal = construirCalendario(
      '2026-12',
      [hab(1, 'EN_MANTENIMIENTO')],
      [],
      HOY,
    );
    expect(cal.ocupacion[dia(20)]).toMatchObject({ total: 0, porcentaje: 0 });
  });
});
