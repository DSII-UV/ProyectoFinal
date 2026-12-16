import { BadRequestException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { PanelService } from './panel.service';

function crear(habitaciones = 15) {
  const query = jest.fn((sql: string, params?: unknown[]) => {
    if (/count\(\*\)::int AS n FROM rooms/.test(sql)) {
      return Promise.resolve({
        rows: habitaciones ? [{ n: habitaciones }] : [],
      });
    }
    if (/AS llegadas/.test(sql)) {
      return Promise.resolve({
        rows: [{ ocupadas: 3, llegadas: 2, salidas: 1, bajas: 4 }],
      });
    }
    if (/AS fecha/.test(sql)) {
      return Promise.resolve({
        rows: [
          {
            fecha: `${String((params as string[])[0]).slice(0, 7)}-01`,
            ocupadas: 5,
          },
          { fecha: 'x-02', ocupadas: 0 },
        ],
      });
    }
    if (/AS hospedaje/.test(sql)) {
      return Promise.resolve({
        rows: [
          {
            mes: '2026-12',
            hospedaje: 1000,
            consumos: 50.5,
            cancelaciones: 10,
          },
        ],
      });
    }
    if (/GROUP BY status/.test(sql)) {
      return Promise.resolve({
        rows: [
          { status: 'CONFIRMADA', n: 4 },
          { status: 'CANCELADA', n: 1 },
        ],
      });
    }
    return Promise.reject(new Error(`Consulta no esperada: ${sql}`));
  });
  return {
    query,
    service: new PanelService({ query } as unknown as DatabaseService),
  };
}

describe('PanelService (RF-07)', () => {
  it('arma el resumen de hoy, la ocupación diaria, los ingresos y los estados', async () => {
    const { service } = crear();
    const panel = await service.panel(undefined, '2026-12-16');
    expect(panel.hoy).toEqual({
      fecha: '2026-12-16',
      habitaciones: 15,
      ocupadas: 3,
      porcentaje: 20,
      llegadas: 2,
      salidas: 1,
      existenciasBajas: 4,
    });
    expect(panel.ocupacionDiaria[0]).toEqual({
      fecha: '2026-12-01',
      ocupadas: 5,
      porcentaje: 33.3,
    });
    expect(panel.ingresosPorMes[0].total).toBe(1060.5);
    expect(panel.reservasPorEstado).toEqual({
      PENDIENTE: 0,
      CONFIRMADA: 4,
      EN_CURSO: 0,
      FINALIZADA: 0,
      CANCELADA: 1,
    });
  });

  it('usa el mes pedido para la ocupación y su año para los ingresos', async () => {
    const { service, query } = crear();
    await service.panel('2027-03', '2026-12-16');
    const params = query.mock.calls.map((c) => (c as unknown[])[1]);
    expect(params).toContainEqual(['2027-03-01']);
    expect(params).toContainEqual(['2027-01-01']);
  });

  it('sin habitaciones el porcentaje es 0', async () => {
    const { service } = crear(0);
    const panel = await service.panel('2026-12', '2026-12-16');
    expect(panel.hoy.porcentaje).toBe(0);
  });

  it('valida el formato del mes', async () => {
    const { service } = crear();
    for (const mes of ['2026-13', 'diciembre', '2026-1']) {
      await expect(service.panel(mes)).rejects.toThrow(BadRequestException);
    }
  });
});
