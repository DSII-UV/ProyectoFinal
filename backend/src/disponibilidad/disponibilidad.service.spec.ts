import { BadRequestException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { DisponibilidadService } from './disponibilidad.service';
import { ReservasLecturaService } from './reservas-lectura.service';

const FILA = {
  id: 7,
  number: '201',
  floor: 2,
  type_id: 2,
  type_name: 'Doble',
  capacity: 2,
  nightly_rate: '200000.00',
};

describe('DisponibilidadService (RF-02)', () => {
  let query: jest.Mock;
  let reservas: { activasEntre: jest.Mock };
  let service: DisponibilidadService;

  beforeEach(() => {
    query = jest.fn().mockResolvedValue({ rows: [FILA] });
    reservas = {
      activasEntre: jest.fn().mockResolvedValue([]),
    };
    service = new DisponibilidadService(
      { query } as unknown as DatabaseService,
      reservas as unknown as ReservasLecturaService,
    );
  });

  const llamada = () => (query.mock.calls as [string, unknown[]][])[0];

  describe('libres', () => {
    const FECHAS = { llegada: '2026-12-20', salida: '2026-12-23' };

    it('exige llegada y salida', async () => {
      await expect(service.libres({})).rejects.toThrow(BadRequestException);
      await expect(service.libres({ llegada: '2026-12-20' })).rejects.toThrow(
        'Indica llegada y salida',
      );
      expect(query).not.toHaveBeenCalled();
    });

    it('devuelve habitaciones con noches y subtotal, sin mantenimiento ni reservadas', async () => {
      const libres = await service.libres(FECHAS);
      const [sql, params] = llamada();
      expect(sql).toContain("r.status <> 'EN_MANTENIMIENTO'");
      expect(sql).toContain('NOT EXISTS');
      expect(sql).toContain('re.check_in < $2');
      expect(sql).toContain('re.check_out > $1');
      expect(params).toEqual(['2026-12-20', '2026-12-23']);
      expect(libres).toEqual([
        {
          id: 7,
          numero: '201',
          piso: 2,
          tipoId: 2,
          tipo: 'Doble',
          capacidad: 2,
          tarifa: 200000,
          noches: 3,
          subtotal: 600000,
        },
      ]);
    });

    it('filtra por tipo y huéspedes después de las fechas', async () => {
      await service.libres({ ...FECHAS, tipoId: 2, huespedes: 2 });
      const [sql, params] = llamada();
      expect(sql).toContain('t.id = $3');
      expect(sql).toContain('t.capacity >= $4');
      expect(params).toEqual(['2026-12-20', '2026-12-23', 2, 2]);
    });
  });

  describe('calendario', () => {
    it('consulta las habitaciones y las reservas del mes y arma la matriz', async () => {
      query.mockResolvedValue({
        rows: [
          {
            id: 7,
            numero: '201',
            piso: 2,
            tipo: 'Doble',
            estado: 'DISPONIBLE',
          },
        ],
      });
      reservas.activasEntre.mockResolvedValue([
        {
          roomId: 7,
          checkIn: '2026-12-20',
          checkOut: '2026-12-22',
          estado: 'CONFIRMADA',
        },
      ]);

      const cal = await service.calendario('2026-12', '2026-12-14');

      expect(reservas.activasEntre).toHaveBeenCalledWith(
        '2026-12-01',
        '2027-01-01',
      );
      expect(cal.dias).toHaveLength(31);
      expect(cal.habitaciones[0].numero).toBe('201');
      expect(cal.habitaciones[0].dias[19]).toBe('RESERVADA');
      expect(cal.ocupacion[19].porcentaje).toBe(100);
    });
  });
});
