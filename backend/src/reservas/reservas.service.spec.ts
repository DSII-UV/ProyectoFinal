import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { JwtPayload } from '../auth/auth.types';
import { DatabaseService } from '../database/database.service';
import { aReserva, ReservaRow, ReservasService } from './reservas.service';

const HUESPED: JwtPayload = { sub: 10, email: 'h@x.com', role: 'HUESPED' };
const RECEPCION: JwtPayload = {
  sub: 2,
  email: 'r@x.com',
  role: 'RECEPCIONISTA',
};

const enDias = (dias: number) => {
  const d = new Date(Date.now() - 5 * 3600 * 1000); // hoy en Colombia
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
};

const fila = (extra: Partial<ReservaRow> = {}): ReservaRow => ({
  id: 1,
  code: 'HB-AAAAAA',
  room_id: 7,
  room_number: '201',
  type_name: 'Doble',
  user_id: 10,
  guest_name: 'Huésped Demo',
  guest_email: 'h@x.com',
  guests: 2,
  check_in: '2026-10-10',
  check_out: '2026-10-12',
  nights: 2,
  high_season_nights: 0,
  nightly_rate: 200000,
  total: 400000,
  cancellation_fee: 0,
  status: 'PENDIENTE',
  created_at: new Date('2026-09-01T12:00:00Z'),
  ...extra,
});

/**
 * Base simulada: cada consulta se responde según el SQL que llega.
 * Así las pruebas no dependen del orden exacto de las consultas.
 */
function crearDb(respuestas: [RegExp, unknown][]) {
  const query = jest.fn((sql: string) => {
    const r = respuestas.find(([patron]) => patron.test(sql));
    if (!r) throw new Error(`Consulta no esperada: ${sql}`);
    const valor = typeof r[1] === 'function' ? (r[1] as () => unknown)() : r[1];
    return valor instanceof Error
      ? Promise.reject(valor)
      : Promise.resolve(valor);
  });
  return {
    query,
    service: new ReservasService({ query } as unknown as DatabaseService),
  };
}

const rows = (r: unknown[]) => ({ rows: r, rowCount: r.length });

describe('ReservasService', () => {
  const solicitud = {
    tipoId: 2,
    llegada: enDias(10),
    salida: enDias(12),
    huespedes: 2,
  };

  describe('crear', () => {
    it('reserva un tipo como huésped: asigna una habitación libre y guarda el total', async () => {
      const { service, query } = crearDb([
        [
          /FROM users WHERE id/,
          rows([{ name: 'Huésped Demo', email: 'h@x.com' }]),
        ],
        [/SELECT capacity FROM room_types/, rows([{ capacity: 2 }])],
        [
          /WHERE r.type_id = \$1/,
          rows([
            { id: 7, status: 'DISPONIBLE', capacity: 2, nightly_rate: 200000 },
          ]),
        ],
        [/INSERT INTO reservations/, rows([{ code: 'HB-AAAAAA' }])],
        [
          /WHERE x.code = \$1/,
          rows([
            fila({ check_in: solicitud.llegada, check_out: solicitud.salida }),
          ]),
        ],
      ]);

      const r = await service.crear(solicitud, HUESPED);

      expect(r.codigo).toBe('HB-AAAAAA');
      const insert = query.mock.calls.find(([sql]) => /INSERT/.test(sql))!;
      const params = insert[1] as unknown[];
      expect(params[1]).toBe(7); // habitación asignada
      expect(params[2]).toBe(10); // cuenta del huésped
      expect(params[4]).toBe('Huésped Demo');
      expect(params[9]).toBe(2); // noches
      expect(params[12]).toBeGreaterThanOrEqual(400000); // total (≥ por temporada alta)
    });

    it('recepción reserva para otra persona y la asocia a su cuenta si existe', async () => {
      const { service, query } = crearDb([
        [/role = 'HUESPED'/, rows([{ id: 33 }])],
        [
          /WHERE r.id = \$1/,
          rows([
            {
              id: 5,
              status: 'DISPONIBLE',
              capacity: 2,
              nightly_rate: 200000,
              libre: true,
            },
          ]),
        ],
        [/INSERT INTO reservations/, rows([{ code: 'HB-BBBBBB' }])],
        [/WHERE x.code = \$1/, rows([fila({ code: 'HB-BBBBBB' })])],
      ]);

      await service.crear(
        {
          ...solicitud,
          tipoId: undefined,
          habitacionId: 5,
          nombreHuesped: 'Ana',
          emailHuesped: 'ana@x.com',
        },
        RECEPCION,
      );

      const params = query.mock.calls.find(([sql]) =>
        /INSERT/.test(sql),
      )![1] as unknown[];
      expect(params[2]).toBe(33);
      expect(params[3]).toBe(2); // created_by = recepcionista
      expect(params[4]).toBe('Ana');
    });

    it('recepción sin cuenta asociada deja user_id en null', async () => {
      const { service, query } = crearDb([
        [/role = 'HUESPED'/, rows([])],
        [
          /WHERE r.id = \$1/,
          rows([
            {
              id: 5,
              status: 'DISPONIBLE',
              capacity: 2,
              nightly_rate: 200000,
              libre: true,
            },
          ]),
        ],
        [/INSERT INTO reservations/, rows([{ code: 'HB-BBBBBB' }])],
        [/WHERE x.code = \$1/, rows([fila({ user_id: null })])],
      ]);
      await service.crear(
        {
          ...solicitud,
          tipoId: undefined,
          habitacionId: 5,
          nombreHuesped: 'Ana',
          emailHuesped: 'ana@x.com',
        },
        RECEPCION,
      );
      const params = query.mock.calls.find(([sql]) =>
        /INSERT/.test(sql),
      )![1] as unknown[];
      expect(params[2]).toBeNull();
    });

    it('recepción debe indicar nombre y correo del huésped (400)', async () => {
      const { service } = crearDb([]);
      await expect(service.crear(solicitud, RECEPCION)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('404 si el usuario del token ya no existe', async () => {
      const { service } = crearDb([[/FROM users WHERE id/, rows([])]]);
      await expect(service.crear(solicitud, HUESPED)).rejects.toThrow(
        NotFoundException,
      );
    });

    const pedirHabitacion = {
      ...solicitud,
      tipoId: undefined,
      habitacionId: 5,
    };
    const conUsuario: [RegExp, unknown] = [
      /FROM users WHERE id/,
      rows([{ name: 'H', email: 'h@x.com' }]),
    ];

    it('404 si la habitación no existe', async () => {
      const { service } = crearDb([conUsuario, [/WHERE r.id = \$1/, rows([])]]);
      await expect(service.crear(pedirHabitacion, HUESPED)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('409 si la habitación está en mantenimiento (RF-04)', async () => {
      const { service } = crearDb([
        conUsuario,
        [
          /WHERE r.id = \$1/,
          rows([
            {
              id: 5,
              status: 'EN_MANTENIMIENTO',
              capacity: 2,
              nightly_rate: 1,
              libre: true,
            },
          ]),
        ],
      ]);
      await expect(service.crear(pedirHabitacion, HUESPED)).rejects.toThrow(
        /mantenimiento/,
      );
    });

    it('400 si hay más huéspedes que la capacidad', async () => {
      const { service } = crearDb([
        conUsuario,
        [
          /WHERE r.id = \$1/,
          rows([
            {
              id: 5,
              status: 'DISPONIBLE',
              capacity: 1,
              nightly_rate: 1,
              libre: true,
            },
          ]),
        ],
      ]);
      await expect(service.crear(pedirHabitacion, HUESPED)).rejects.toThrow(
        /máximo 1 huéspedes/,
      );
    });

    it('409 si la habitación ya está reservada en esas fechas', async () => {
      const { service } = crearDb([
        conUsuario,
        [
          /WHERE r.id = \$1/,
          rows([
            {
              id: 5,
              status: 'DISPONIBLE',
              capacity: 2,
              nightly_rate: 1,
              libre: false,
            },
          ]),
        ],
      ]);
      await expect(service.crear(pedirHabitacion, HUESPED)).rejects.toThrow(
        ConflictException,
      );
    });

    it('404 si el tipo no existe', async () => {
      const { service } = crearDb([
        conUsuario,
        [/SELECT capacity FROM room_types/, rows([])],
      ]);
      await expect(service.crear(solicitud, HUESPED)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('400 si el tipo no admite tantos huéspedes', async () => {
      const { service } = crearDb([
        conUsuario,
        [/SELECT capacity FROM room_types/, rows([{ capacity: 1 }])],
      ]);
      await expect(service.crear(solicitud, HUESPED)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('409 si no quedan habitaciones libres del tipo', async () => {
      const { service } = crearDb([
        conUsuario,
        [/SELECT capacity FROM room_types/, rows([{ capacity: 2 }])],
        [/WHERE r.type_id = \$1/, rows([])],
      ]);
      await expect(service.crear(solicitud, HUESPED)).rejects.toThrow(
        /No hay habitaciones libres/,
      );
    });

    it('si el código ya existe genera otro y reintenta', async () => {
      const duplicado = Object.assign(new Error('duplicado'), {
        code: '23505',
      });
      let intentos = 0;
      const { service } = crearDb([
        conUsuario,
        [/SELECT capacity FROM room_types/, rows([{ capacity: 2 }])],
        [
          /WHERE r.type_id = \$1/,
          rows([{ id: 7, status: 'DISPONIBLE', capacity: 2, nightly_rate: 1 }]),
        ],
        [
          /INSERT INTO reservations/,
          () => (++intentos < 3 ? duplicado : rows([{ code: 'HB-CCCCCC' }])),
        ],
        [/WHERE x.code = \$1/, rows([fila({ code: 'HB-CCCCCC' })])],
      ]);
      await expect(service.crear(solicitud, HUESPED)).resolves.toMatchObject({
        codigo: 'HB-CCCCCC',
      });
      expect(intentos).toBe(3);
    });

    it('propaga errores de base de datos que no son de código repetido', async () => {
      const { service } = crearDb([
        conUsuario,
        [/SELECT capacity FROM room_types/, rows([{ capacity: 2 }])],
        [
          /WHERE r.type_id = \$1/,
          rows([{ id: 7, status: 'DISPONIBLE', capacity: 2, nightly_rate: 1 }]),
        ],
        [/INSERT INTO reservations/, new Error('se cayó la base')],
      ]);
      await expect(service.crear(solicitud, HUESPED)).rejects.toThrow(
        'se cayó la base',
      );
    });

    it('se rinde después de 5 códigos repetidos', async () => {
      const duplicado = Object.assign(new Error('duplicado'), {
        code: '23505',
      });
      const { service, query } = crearDb([
        conUsuario,
        [/SELECT capacity FROM room_types/, rows([{ capacity: 2 }])],
        [
          /WHERE r.type_id = \$1/,
          rows([{ id: 7, status: 'DISPONIBLE', capacity: 2, nightly_rate: 1 }]),
        ],
        [/INSERT INTO reservations/, duplicado],
      ]);
      await expect(service.crear(solicitud, HUESPED)).rejects.toThrow(
        'duplicado',
      );
      expect(
        query.mock.calls.filter(([sql]) => /INSERT/.test(sql)),
      ).toHaveLength(5);
    });
  });

  describe('crear con reservas simultáneas (RF-09)', () => {
    const conUsuario: [RegExp, unknown] = [
      /FROM users WHERE id/,
      rows([{ name: 'Huésped Demo', email: 'h@x.com' }]),
    ];
    const cruce = () =>
      Object.assign(new Error('conflicting key value'), { code: '23P01' });

    it('por tipo: si otra reserva ganó la habitación, toma la siguiente libre', async () => {
      let elecciones = 0;
      const { service, query } = crearDb([
        conUsuario,
        [/SELECT capacity FROM room_types/, rows([{ capacity: 2 }])],
        [
          /WHERE r.type_id = \$1/,
          () =>
            rows([
              {
                id: ++elecciones === 1 ? 7 : 8,
                status: 'DISPONIBLE',
                capacity: 2,
                nightly_rate: 1,
              },
            ]),
        ],
        [
          /INSERT INTO reservations/,
          () => (elecciones === 1 ? cruce() : rows([{ code: 'HB-DDDDDD' }])),
        ],
        [/WHERE x.code = \$1/, rows([fila({ code: 'HB-DDDDDD' })])],
      ]);
      await expect(service.crear(solicitud, HUESPED)).resolves.toMatchObject({
        codigo: 'HB-DDDDDD',
      });
      const inserts = query.mock.calls.filter(([sql]) => /INSERT/.test(sql));
      expect(inserts).toHaveLength(2);
      expect((inserts[1] as unknown[])[1]).toEqual(expect.arrayContaining([8]));
    });

    it('por habitación: la reserva que pierde la carrera recibe 409', async () => {
      const { service, query } = crearDb([
        conUsuario,
        [
          /WHERE r.id = \$1/,
          rows([
            {
              id: 7,
              status: 'DISPONIBLE',
              capacity: 2,
              nightly_rate: 1,
              libre: true,
            },
          ]),
        ],
        [/INSERT INTO reservations/, cruce],
      ]);
      await expect(
        service.crear(
          {
            habitacionId: 7,
            llegada: solicitud.llegada,
            salida: solicitud.salida,
            huespedes: 2,
          },
          HUESPED,
        ),
      ).rejects.toThrow(ConflictException);
      expect(
        query.mock.calls.filter(([sql]) => /INSERT/.test(sql)),
      ).toHaveLength(1);
    });

    it('un deadlock entre reservas simultáneas se reintenta y, si la habitación ya no está libre, da 409', async () => {
      const deadlock = Object.assign(new Error('deadlock detected'), {
        code: '40P01',
      });
      let consultas = 0;
      const { service, query } = crearDb([
        conUsuario,
        [
          /WHERE r.id = \$1/,
          () =>
            rows([
              {
                id: 7,
                status: 'DISPONIBLE',
                capacity: 2,
                nightly_rate: 1,
                // El primer intento la ve libre; al reintentar ya la ganó otra.
                libre: ++consultas === 1,
              },
            ]),
        ],
        [/INSERT INTO reservations/, deadlock],
      ]);
      await expect(
        service.crear(
          {
            habitacionId: 7,
            llegada: solicitud.llegada,
            salida: solicitud.salida,
            huespedes: 2,
          },
          HUESPED,
        ),
      ).rejects.toThrow(/ya está reservada/);
      expect(
        query.mock.calls.filter(([sql]) => /INSERT/.test(sql)),
      ).toHaveLength(1);
    });

    it('si el deadlock se repite 5 veces responde 409', async () => {
      const { service } = crearDb([
        conUsuario,
        [/SELECT capacity FROM room_types/, rows([{ capacity: 2 }])],
        [
          /WHERE r.type_id = \$1/,
          rows([{ id: 7, status: 'DISPONIBLE', capacity: 2, nightly_rate: 1 }]),
        ],
        [
          /INSERT INTO reservations/,
          () => Object.assign(new Error('deadlock'), { code: '40P01' }),
        ],
      ]);
      await expect(service.crear(solicitud, HUESPED)).rejects.toThrow(
        ConflictException,
      );
    });

    it('por tipo: después de 5 cruces seguidos responde 409', async () => {
      const { service } = crearDb([
        conUsuario,
        [/SELECT capacity FROM room_types/, rows([{ capacity: 2 }])],
        [
          /WHERE r.type_id = \$1/,
          rows([{ id: 7, status: 'DISPONIBLE', capacity: 2, nightly_rate: 1 }]),
        ],
        [/INSERT INTO reservations/, cruce],
      ]);
      await expect(service.crear(solicitud, HUESPED)).rejects.toThrow(
        /ya está reservada/,
      );
    });
  });

  describe('listar y obtener', () => {
    it('el huésped solo lista sus reservas', async () => {
      const { service, query } = crearDb([
        [/FROM reservations x/, rows([fila()])],
      ]);
      await service.listar(HUESPED);
      expect(query.mock.calls[0][0]).toMatch(/x.user_id = \$1/);
      expect(query.mock.calls[0][1]).toEqual([10]);
    });

    it('recepción lista todas y puede filtrar por estado', async () => {
      const { service, query } = crearDb([
        [/FROM reservations x/, rows([fila(), fila({ id: 2 })])],
      ]);
      const r = await service.listar(RECEPCION, 'CONFIRMADA');
      expect(r).toHaveLength(2);
      expect(query.mock.calls[0][0]).not.toMatch(/x.user_id = /);
      expect(query.mock.calls[0][1]).toEqual(['CONFIRMADA']);
    });

    it('recepción sin filtro no agrega WHERE', async () => {
      const { service, query } = crearDb([[/FROM reservations x/, rows([])]]);
      await service.listar(RECEPCION);
      expect(query.mock.calls[0][0]).not.toMatch(/WHERE/);
    });

    it('rechaza un estado inválido en el filtro', async () => {
      const { service } = crearDb([]);
      await expect(service.listar(RECEPCION, 'X')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('el huésped no puede ver una reserva ajena (404)', async () => {
      const { service } = crearDb([
        [/WHERE x.code/, rows([fila({ user_id: 99 })])],
      ]);
      await expect(service.obtener('HB-AAAAAA', HUESPED)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('404 si el código no existe; busca sin importar mayúsculas', async () => {
      const { service, query } = crearDb([[/WHERE x.code/, rows([])]]);
      await expect(service.obtener('hb-zzzzzz', RECEPCION)).rejects.toThrow(
        NotFoundException,
      );
      expect(query.mock.calls[0][1]).toEqual(['HB-ZZZZZZ']);
    });
  });

  describe('cambiarEstado y cancelar', () => {
    const conFila = (f: ReservaRow, rowCount = 1) =>
      crearDb([
        [/WHERE x.code/, rows([f])],
        [/UPDATE reservations/, { rows: [], rowCount }],
      ]);

    it('recepción confirma una reserva pendiente', async () => {
      const { service, query } = conFila(fila());
      await service.cambiarEstado(
        'HB-AAAAAA',
        { estado: 'CONFIRMADA' },
        RECEPCION,
      );
      const update = query.mock.calls.find(([sql]) => /UPDATE/.test(sql))!;
      expect(update[1]).toEqual(['CONFIRMADA', 0, 1, 'PENDIENTE']);
    });

    it('409 con una transición no permitida', async () => {
      const { service } = conFila(fila({ status: 'FINALIZADA' }));
      await expect(
        service.cambiarEstado('HB-AAAAAA', { estado: 'EN_CURSO' }, RECEPCION),
      ).rejects.toThrow(ConflictException);
    });

    it('400 si no viene un estado válido', async () => {
      const { service } = conFila(fila());
      await expect(
        service.cambiarEstado('HB-AAAAAA', null, RECEPCION),
      ).rejects.toThrow(BadRequestException);
    });

    it('409 si otro usuario cambió el estado al mismo tiempo', async () => {
      const { service } = conFila(fila(), 0);
      await expect(
        service.cambiarEstado('HB-AAAAAA', { estado: 'CONFIRMADA' }, RECEPCION),
      ).rejects.toThrow(/cambió de estado/);
    });

    it('cambiarEstado a CANCELADA aplica la regla de cancelación', async () => {
      const { service, query } = conFila(fila({ check_in: enDias(30) }));
      await service.cambiarEstado(
        'HB-AAAAAA',
        { estado: 'CANCELADA' },
        RECEPCION,
      );
      const update = query.mock.calls.find(([sql]) => /UPDATE/.test(sql))!;
      expect(update[1]).toEqual(['CANCELADA', 0, 1, 'PENDIENTE']);
    });

    it('cancelar con más de 48 h: sin cargo', async () => {
      const { service, query } = conFila(fila({ check_in: '2026-10-10' }));
      await service.cancelar(
        'HB-AAAAAA',
        HUESPED,
        new Date('2026-10-01T12:00:00Z'),
      );
      expect(query.mock.calls.find(([sql]) => /UPDATE/.test(sql))![1]).toEqual([
        'CANCELADA',
        0,
        1,
        'PENDIENTE',
      ]);
    });

    it('cancelar dentro de las 48 h cobra la primera noche', async () => {
      const { service, query } = conFila(
        fila({ check_in: '2026-10-10', status: 'CONFIRMADA' }),
      );
      await service.cancelar(
        'HB-AAAAAA',
        HUESPED,
        new Date('2026-10-09T12:00:00Z'),
      );
      expect(query.mock.calls.find(([sql]) => /UPDATE/.test(sql))![1]).toEqual([
        'CANCELADA',
        200000,
        1,
        'CONFIRMADA',
      ]);
    });

    it('en temporada alta la primera noche cobrada incluye el recargo', async () => {
      const { service, query } = conFila(fila({ check_in: '2026-12-20' }));
      await service.cancelar(
        'HB-AAAAAA',
        HUESPED,
        new Date('2026-12-20T00:00:00Z'),
      );
      expect(query.mock.calls.find(([sql]) => /UPDATE/.test(sql))![1]).toEqual([
        'CANCELADA',
        240000,
        1,
        'PENDIENTE',
      ]);
    });

    it('no se puede cancelar una reserva en curso (409)', async () => {
      const { service } = conFila(fila({ status: 'EN_CURSO' }));
      await expect(service.cancelar('HB-AAAAAA', HUESPED)).rejects.toThrow(
        ConflictException,
      );
    });
  });

  it('aReserva convierte la fila a la forma de la API', () => {
    expect(aReserva(fila())).toEqual({
      id: 1,
      codigo: 'HB-AAAAAA',
      habitacion: { id: 7, numero: '201', tipo: 'Doble' },
      huesped: { nombre: 'Huésped Demo', email: 'h@x.com' },
      huespedes: 2,
      llegada: '2026-10-10',
      salida: '2026-10-12',
      noches: 2,
      nochesTemporadaAlta: 0,
      tarifa: 200000,
      total: 400000,
      cargoCancelacion: 0,
      estado: 'PENDIENTE',
      creadaEn: '2026-09-01T12:00:00.000Z',
    });
  });
});
