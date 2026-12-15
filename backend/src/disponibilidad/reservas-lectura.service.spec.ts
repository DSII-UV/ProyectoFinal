import { DatabaseService } from '../database/database.service';
import {
  ReservasLecturaService,
  sqlReservaQueSeCruza,
} from './reservas-lectura.service';

describe('ReservasLecturaService', () => {
  it('consulta solo reservas activas que se cruzan con el rango', async () => {
    const fila = {
      roomId: 1,
      checkIn: '2026-12-20',
      checkOut: '2026-12-23',
      estado: 'CONFIRMADA',
    };
    const query = jest.fn().mockResolvedValue({ rows: [fila] });
    const service = new ReservasLecturaService({
      query,
    } as unknown as DatabaseService);

    await expect(
      service.activasEntre('2026-12-01', '2027-01-01'),
    ).resolves.toEqual([fila]);
    const [sql, params] = query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain('check_in < $2 AND check_out > $1');
    expect(params).toEqual([
      '2026-12-01',
      '2027-01-01',
      ['PENDIENTE', 'CONFIRMADA', 'EN_CURSO'],
    ]);
  });

  it('sqlReservaQueSeCruza arma la condición de solapamiento', () => {
    const sql = sqlReservaQueSeCruza('r', '$1', '$2');
    expect(sql).toContain('re.room_id = r.id');
    expect(sql).toContain(
      "re.status IN ('PENDIENTE', 'CONFIRMADA', 'EN_CURSO')",
    );
    expect(sql).toContain('re.check_in < $2');
    expect(sql).toContain('re.check_out > $1');
  });
});
