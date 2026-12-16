import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { JwtPayload } from '../auth/auth.types';
import { DatabaseService } from '../database/database.service';
import { ReservasService } from '../reservas/reservas.service';
import { Reserva } from '../reservas/reservas.types';
import { cuentaPdf } from './cuenta-pdf';
import { RecepcionService } from './recepcion.service';

const RECEPCION: JwtPayload = { sub: 2, email: 'r@x', role: 'RECEPCIONISTA' };

const reserva = (extra: Partial<Reserva> = {}): Reserva => ({
  id: 9,
  codigo: 'HB-AAAAAA',
  habitacion: { id: 7, numero: '201', tipo: 'Doble' },
  huesped: { nombre: 'Ana', email: 'ana@x.com' },
  huespedes: 2,
  llegada: '2026-12-20',
  salida: '2026-12-22',
  noches: 2,
  nochesTemporadaAlta: 2,
  tarifa: 200000,
  total: 480000,
  cargoCancelacion: 0,
  estado: 'CONFIRMADA',
  creadaEn: '2026-12-01T00:00:00.000Z',
  ...extra,
});

function crear(opciones: {
  reserva?: Reserva;
  estadoHabitacion?: string;
  destino?: object | undefined;
  rowCount?: number;
  errorUpdate?: Error;
  consumos?: object[];
}) {
  let actual = opciones.reserva ?? reserva();
  const reservas = {
    obtener: jest.fn(() => Promise.resolve(actual)),
    cambiarEstado: jest.fn(
      (_c: string, body: { estado: Reserva['estado'] }) => {
        actual = { ...actual, estado: body.estado };
        return Promise.resolve(actual);
      },
    ),
  };
  const query = jest.fn((sql: string) => {
    if (/SELECT status FROM rooms/.test(sql)) {
      return Promise.resolve({
        rows: opciones.estadoHabitacion
          ? [{ status: opciones.estadoHabitacion }]
          : [],
      });
    }
    if (/UPDATE rooms/.test(sql)) return Promise.resolve({ rowCount: 1 });
    if (/AS libre/.test(sql)) {
      return Promise.resolve({
        rows: opciones.destino ? [opciones.destino] : [],
      });
    }
    if (/UPDATE reservations SET room_id/.test(sql)) {
      return opciones.errorUpdate
        ? Promise.reject(opciones.errorUpdate)
        : Promise.resolve({ rowCount: opciones.rowCount ?? 1 });
    }
    if (/FROM consumptions/.test(sql)) {
      return Promise.resolve({ rows: opciones.consumos ?? [] });
    }
    return Promise.reject(new Error(`Consulta no esperada: ${sql}`));
  });
  const service = new RecepcionService(
    { query } as unknown as DatabaseService,
    reservas as unknown as ReservasService,
  );
  const estadosHabitacion = () =>
    query.mock.calls
      .filter(([sql]) => /UPDATE rooms/.test(sql))
      .map((c) => (c as unknown[])[1]);
  return { service, reservas, query, estadosHabitacion };
}

describe('RecepcionService (RF-06)', () => {
  describe('check-in', () => {
    it('pasa la reserva a En curso y la habitación a Ocupada', async () => {
      const { service, estadosHabitacion } = crear({});
      const r = await service.checkIn('HB-AAAAAA', RECEPCION, '2026-12-20');
      expect(r.estado).toBe('EN_CURSO');
      expect(estadosHabitacion()).toEqual([['OCUPADA', 7]]);
    });

    it('una reserva pendiente se confirma en el mismo paso', async () => {
      const { service, reservas } = crear({
        reserva: reserva({ estado: 'PENDIENTE' }),
        estadoHabitacion: 'DISPONIBLE',
      });
      await service.checkIn('HB-AAAAAA', RECEPCION, '2026-12-21');
      expect(reservas.cambiarEstado.mock.calls.map((c) => c[1].estado)).toEqual(
        ['CONFIRMADA', 'EN_CURSO'],
      );
    });

    it('no antes del día de llegada ni después de la salida', async () => {
      const { service } = crear({});
      await expect(
        service.checkIn('HB-AAAAAA', RECEPCION, '2026-12-19'),
      ).rejects.toThrow(/a partir del 2026-12-20/);
      await expect(
        service.checkIn('HB-AAAAAA', RECEPCION, '2026-12-22'),
      ).rejects.toThrow(/ya pasó/);
    });

    it('no si la habitación está en mantenimiento u ocupada', async () => {
      for (const estado of ['EN_MANTENIMIENTO', 'OCUPADA']) {
        const { service } = crear({ estadoHabitacion: estado });
        await expect(
          service.checkIn('HB-AAAAAA', RECEPCION, '2026-12-20'),
        ).rejects.toThrow(ConflictException);
      }
    });
  });

  it('check-out: finaliza, deja la habitación en limpieza y devuelve la cuenta', async () => {
    const { service, estadosHabitacion } = crear({
      reserva: reserva({ estado: 'EN_CURSO' }),
      consumos: [
        { producto: 'Agua', cantidad: 2, precioUnitario: 3500, total: 7000 },
        { producto: 'Snack', cantidad: 1, precioUnitario: 6000, total: 6000 },
      ],
    });
    const cuenta = await service.checkOut('HB-AAAAAA', RECEPCION);
    expect(cuenta.reserva.estado).toBe('FINALIZADA');
    expect(estadosHabitacion()).toEqual([['EN_LIMPIEZA', 7]]);
    expect(cuenta).toMatchObject({
      hospedaje: 480000,
      totalConsumos: 13000,
      total: 493000,
    });
  });

  it('la cuenta de una reserva cancelada solo cobra el cargo de cancelación', async () => {
    const { service } = crear({
      reserva: reserva({ estado: 'CANCELADA', cargoCancelacion: 240000 }),
    });
    await expect(service.cuenta('HB-AAAAAA', RECEPCION)).resolves.toMatchObject(
      {
        hospedaje: 0,
        total: 240000,
      },
    );
  });

  describe('cambio de habitación', () => {
    const libre = {
      status: 'DISPONIBLE',
      number: '205',
      capacity: 2,
      libre: true,
    };

    it('mueve una reserva confirmada sin tocar el estado de las habitaciones', async () => {
      const { service, query, estadosHabitacion } = crear({ destino: libre });
      await service.cambiarHabitacion(
        'HB-AAAAAA',
        { habitacionId: 11 },
        RECEPCION,
      );
      const update = query.mock.calls.find(([sql]) =>
        /SET room_id/.test(sql),
      ) as unknown[];
      expect(update[1]).toEqual([11, 9, 7, 'CONFIRMADA']);
      expect(estadosHabitacion()).toEqual([]);
    });

    it('con el huésped alojado: la anterior queda en limpieza y la nueva ocupada', async () => {
      const { service, estadosHabitacion } = crear({
        reserva: reserva({ estado: 'EN_CURSO' }),
        destino: libre,
      });
      await service.cambiarHabitacion(
        'HB-AAAAAA',
        { habitacionId: 11 },
        RECEPCION,
      );
      expect(estadosHabitacion()).toEqual([
        ['EN_LIMPIEZA', 7],
        ['OCUPADA', 11],
      ]);
    });

    it('valida el cuerpo, la habitación y el estado de la reserva', async () => {
      const casos: [object, object, unknown][] = [
        [{}, { habitacionId: 'x' }, BadRequestException],
        [{}, { habitacionId: 7 }, BadRequestException],
        [{}, { habitacionId: 11 }, NotFoundException],
        [
          { destino: { ...libre, status: 'EN_MANTENIMIENTO' } },
          { habitacionId: 11 },
          ConflictException,
        ],
        [
          { destino: { ...libre, capacity: 1 } },
          { habitacionId: 11 },
          BadRequestException,
        ],
        [
          { destino: { ...libre, libre: false } },
          { habitacionId: 11 },
          ConflictException,
        ],
        [
          {
            reserva: reserva({ estado: 'EN_CURSO' }),
            destino: { ...libre, status: 'OCUPADA' },
          },
          { habitacionId: 11 },
          ConflictException,
        ],
        [
          { reserva: reserva({ estado: 'FINALIZADA' }), destino: libre },
          { habitacionId: 11 },
          ConflictException,
        ],
        [
          { destino: libre, rowCount: 0 },
          { habitacionId: 11 },
          ConflictException,
        ],
        [
          {
            destino: libre,
            errorUpdate: Object.assign(new Error('cruce'), { code: '23P01' }),
          },
          { habitacionId: 11 },
          ConflictException,
        ],
        [
          {
            destino: libre,
            errorUpdate: Object.assign(new Error('deadlock'), {
              code: '40P01',
            }),
          },
          { habitacionId: 11 },
          ConflictException,
        ],
      ];
      for (const [opciones, body, error] of casos) {
        const { service } = crear(opciones);
        await expect(
          service.cambiarHabitacion('HB-AAAAAA', body, RECEPCION),
        ).rejects.toBeInstanceOf(error);
      }
    });

    it('propaga otros errores de la base', async () => {
      const { service } = crear({
        destino: libre,
        errorUpdate: new Error('caída'),
      });
      await expect(
        service.cambiarHabitacion('HB-AAAAAA', { habitacionId: 11 }, RECEPCION),
      ).rejects.toThrow('caída');
    });
  });

  it('genera la cuenta en PDF', async () => {
    const pdf = await cuentaPdf({
      reserva: reserva({ cargoCancelacion: 1000 }),
      hospedaje: 480000,
      consumos: [
        {
          producto: 'Agua',
          cantidad: 1,
          precioUnitario: 3500,
          total: 3500,
          fecha: new Date(),
        },
      ],
      totalConsumos: 3500,
      cargoCancelacion: 1000,
      total: 484500,
      generadaEn: new Date().toISOString(),
    });
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.length).toBeGreaterThan(1000);

    const vacia = await cuentaPdf({
      reserva: reserva({ nochesTemporadaAlta: 0 }),
      hospedaje: 400000,
      consumos: [],
      totalConsumos: 0,
      cargoCancelacion: 0,
      total: 400000,
      generadaEn: new Date().toISOString(),
    });
    expect(vacia.subarray(0, 5).toString()).toBe('%PDF-');
  });
});
