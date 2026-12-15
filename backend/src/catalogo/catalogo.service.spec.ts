import { NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { CatalogoService } from './catalogo.service';

const SUITE = {
  id: 3,
  name: 'Suite',
  description: 'Suite familiar con sala',
  capacity: 4,
  nightly_rate: '380000.00',
  amenities: ['WiFi', 'Jacuzzi'],
  images: ['/habitaciones/suite-1.svg'],
  habitaciones_libres: '3',
};

describe('CatalogoService (RF-01)', () => {
  let query: jest.Mock;
  let service: CatalogoService;

  beforeEach(() => {
    query = jest.fn().mockResolvedValue({ rows: [SUITE] });
    service = new CatalogoService({ query } as unknown as DatabaseService);
  });

  const llamada = () => (query.mock.calls as [string, unknown[]][])[0];
  const sql = () => llamada()[0];
  const params = () => llamada()[1];

  it('sin filtros lista todo, ordenado por precio', async () => {
    const tipos = await service.listar();

    expect(sql()).not.toMatch(/WHERE t\./);
    expect(sql()).not.toContain('HAVING');
    expect(sql()).toContain('ORDER BY t.nightly_rate');
    expect(params()).toEqual([]);
    expect(tipos).toEqual([
      {
        id: 3,
        nombre: 'Suite',
        descripcion: 'Suite familiar con sala',
        capacidad: 4,
        tarifa: 380000,
        amenidades: ['WiFi', 'Jacuzzi'],
        imagenes: ['/habitaciones/suite-1.svg'],
        habitacionesLibres: 3,
      },
    ]);
  });

  it('nunca cuenta habitaciones en mantenimiento como libres', async () => {
    await service.listar();
    expect(sql()).toContain("r.status <> 'EN_MANTENIMIENTO'");
  });

  it('arma la consulta con parámetros numerados (sin concatenar valores)', async () => {
    await service.listar({
      huespedes: 2,
      tipoId: 3,
      precioMin: 100000,
      precioMax: 400000,
    });

    expect(sql()).toContain(
      'WHERE t.capacity >= $1 AND t.id = $2 AND t.nightly_rate >= $3 AND t.nightly_rate <= $4',
    );
    expect(params()).toEqual([2, 3, 100000, 400000]);
  });

  it('con fechas exige habitaciones libres y calcula noches y subtotal', async () => {
    const [suite] = await service.listar({
      llegada: '2026-12-20',
      salida: '2026-12-23',
    });

    expect(sql()).toContain('HAVING');
    expect(suite.noches).toBe(3);
    expect(suite.subtotal).toBe(3 * 380000);
  });

  it('con fechas descuenta las habitaciones con reservas que se cruzan', async () => {
    await service.listar({
      huespedes: 2,
      llegada: '2026-12-20',
      salida: '2026-12-23',
    });
    expect(sql()).toContain('NOT EXISTS');
    expect(sql()).toContain('re.check_in < $3');
    expect(sql()).toContain('re.check_out > $2');
    expect(params()).toEqual([2, '2026-12-20', '2026-12-23']);
  });

  it('sin fechas no mira las reservas', async () => {
    await service.listar({ huespedes: 2 });
    expect(sql()).not.toContain('reservations');
  });

  it('acepta amenidades o imágenes nulas', async () => {
    query.mockResolvedValue({
      rows: [{ ...SUITE, amenities: null, images: null }],
    });
    const [suite] = await service.listar();
    expect(suite.amenidades).toEqual([]);
    expect(suite.imagenes).toEqual([]);
  });

  it('detalle devuelve un tipo por id', async () => {
    const suite = await service.detalle(3);
    expect(params()).toEqual([3]);
    expect(suite.nombre).toBe('Suite');
    expect(suite.noches).toBeUndefined();
  });

  it('detalle responde 404 si el tipo no existe', async () => {
    query.mockResolvedValue({ rows: [] });
    await expect(service.detalle(99)).rejects.toThrow(NotFoundException);
  });
});
