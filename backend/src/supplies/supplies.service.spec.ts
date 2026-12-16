import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { SuppliesService } from './supplies.service';

describe('SuppliesService', () => {
  let query: jest.Mock;
  let service: SuppliesService;

  beforeEach(() => {
    query = jest.fn();
    service = new SuppliesService({ query } as unknown as DatabaseService);
  });

  it('items lista el catálogo', async () => {
    query.mockResolvedValue({ rows: [{ id: 1 }] });
    await expect(service.items()).resolves.toEqual([{ id: 1 }]);
  });

  it('createItem usa precio 0 por defecto o el indicado', async () => {
    query.mockResolvedValue({ rows: [{ id: 1 }] });
    await service.createItem({ name: 'Toalla', category: 'TOALLAS' });
    expect(query).toHaveBeenLastCalledWith(expect.any(String), [
      'Toalla',
      'TOALLAS',
      0,
    ]);
    await service.createItem({
      name: 'Agua',
      category: 'MINIBAR',
      unit_price: 3500,
    });
    expect(query).toHaveBeenLastCalledWith(expect.any(String), [
      'Agua',
      'MINIBAR',
      3500,
    ]);
  });

  it('createItem valida y traduce errores', async () => {
    await expect(
      service.createItem({ name: 'X', category: 'OTRA' }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.createItem({ name: 'X', category: 'KITS', unit_price: -1 }),
    ).rejects.toThrow(BadRequestException);
    query.mockRejectedValueOnce({ code: '23505' });
    await expect(
      service.createItem({ name: 'X', category: 'KITS' }),
    ).rejects.toThrow(ConflictException);
    query.mockRejectedValueOnce(new Error('caída'));
    await expect(
      service.createItem({ name: 'X', category: 'KITS' }),
    ).rejects.toThrow('caída');
  });

  it('stockOfRoom devuelve existencias o 404', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ '?column?': 1 }] })
      .mockResolvedValueOnce({ rows: [{ item_id: 1, quantity: 4 }] });
    await expect(service.stockOfRoom(1)).resolves.toEqual([
      { item_id: 1, quantity: 4 },
    ]);
    query.mockResolvedValueOnce({ rows: [] });
    await expect(service.stockOfRoom(9)).rejects.toThrow(NotFoundException);
  });

  it('setStock con y sin mínimo', async () => {
    query.mockResolvedValue({ rows: [{ quantity: 5 }] });
    await expect(
      service.setStock(1, 2, { quantity: 5, min_quantity: 1 }),
    ).resolves.toEqual({ quantity: 5 });
    expect(query).toHaveBeenLastCalledWith(expect.any(String), [1, 2, 5, 1]);
    await service.setStock(1, 2, { quantity: 5 });
    expect(query).toHaveBeenLastCalledWith(expect.any(String), [1, 2, 5, null]);
  });

  it('setStock valida y traduce errores', async () => {
    await expect(service.setStock(1, 2, { quantity: -1 })).rejects.toThrow(
      BadRequestException,
    );
    query.mockRejectedValueOnce({ code: '23503' });
    await expect(service.setStock(1, 2, { quantity: 1 })).rejects.toThrow(
      BadRequestException,
    );
    query.mockRejectedValueOnce(new Error('caída'));
    await expect(service.setStock(1, 2, { quantity: 1 })).rejects.toThrow(
      'caída',
    );
  });

  it('lowStock lista lo que está en el mínimo', async () => {
    query.mockResolvedValue({ rows: [{ room_number: '101' }] });
    await expect(service.lowStock()).resolves.toEqual([{ room_number: '101' }]);
  });

  it('consume descuenta y devuelve el cargo', async () => {
    query.mockResolvedValue({ rows: [{ id: 1, total: 7000 }] });
    await expect(
      service.consume({ room_id: 1, item_id: 3, quantity: 2 }),
    ).resolves.toEqual({ id: 1, total: 7000 });
    expect(query).toHaveBeenLastCalledWith(expect.any(String), [1, 3, 2, null]);
    await service.consume({
      room_id: 1,
      item_id: 3,
      quantity: 2,
      reservation_id: 8,
    });
    expect(query).toHaveBeenLastCalledWith(expect.any(String), [1, 3, 2, 8]);
  });

  it('consume da 409 sin existencias y valida el cuerpo', async () => {
    query.mockResolvedValue({ rows: [] });
    await expect(
      service.consume({ room_id: 1, item_id: 3, quantity: 99 }),
    ).rejects.toThrow(ConflictException);
    await expect(service.consume({ room_id: 1 })).rejects.toThrow(
      BadRequestException,
    );
  });

  it('consumptions suma el total y aplica filtros', async () => {
    query.mockResolvedValue({ rows: [{ total: 3500 }, { total: 7000.5 }] });
    await expect(service.consumptions()).resolves.toEqual({
      items: [{ total: 3500 }, { total: 7000.5 }],
      total: 10500.5,
    });
    expect(query).toHaveBeenLastCalledWith(expect.any(String), [null, null]);
    await service.consumptions('2', '8');
    expect(query).toHaveBeenLastCalledWith(expect.any(String), [2, 8]);
  });

  it('consumptions rechaza filtros inválidos', async () => {
    await expect(service.consumptions('abc')).rejects.toThrow(
      BadRequestException,
    );
  });
});
