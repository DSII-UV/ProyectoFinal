import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { RoomsService } from './rooms.service';

describe('RoomsService', () => {
  const sala = {
    id: 1,
    number: '101',
    floor: 1,
    type_id: 1,
    type_name: 'Sencilla',
    status: 'DISPONIBLE',
  };
  let query: jest.Mock;
  let service: RoomsService;

  beforeEach(() => {
    query = jest.fn();
    service = new RoomsService({ query } as unknown as DatabaseService);
  });

  it('findAll lista todas o filtra por estado válido', async () => {
    query.mockResolvedValue({ rows: [sala] });
    await expect(service.findAll()).resolves.toEqual([sala]);
    await expect(service.findAll('OCUPADA')).resolves.toEqual([sala]);
    expect(query).toHaveBeenLastCalledWith(expect.any(String), ['OCUPADA']);
  });

  it('findAll rechaza un estado inválido', async () => {
    await expect(service.findAll('ROTA')).rejects.toThrow(BadRequestException);
  });

  it('findOne devuelve la habitación o 404', async () => {
    query.mockResolvedValueOnce({ rows: [sala] });
    await expect(service.findOne(1)).resolves.toEqual(sala);
    query.mockResolvedValueOnce({ rows: [] });
    await expect(service.findOne(9)).rejects.toThrow(NotFoundException);
  });

  it('create inserta con estado DISPONIBLE por defecto', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ id: 1 }] })
      .mockResolvedValueOnce({ rows: [sala] });
    await expect(
      service.create({ number: '101', floor: 1, type_id: 1 }),
    ).resolves.toEqual(sala);
    expect(query).toHaveBeenNthCalledWith(1, expect.any(String), [
      '101',
      1,
      1,
      'DISPONIBLE',
    ]);
  });

  it('create acepta un estado explícito', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ id: 1 }] })
      .mockResolvedValueOnce({ rows: [sala] });
    await service.create({
      number: '101',
      floor: 1,
      type_id: 1,
      status: 'EN_LIMPIEZA',
    });
    expect(query).toHaveBeenNthCalledWith(1, expect.any(String), [
      '101',
      1,
      1,
      'EN_LIMPIEZA',
    ]);
  });

  it('create traduce los errores de la base', async () => {
    const body = { number: '101', floor: 1, type_id: 1 };
    query.mockRejectedValueOnce({ code: '23505' });
    await expect(service.create(body)).rejects.toThrow(ConflictException);
    query.mockRejectedValueOnce({ code: '23503' });
    await expect(service.create(body)).rejects.toThrow(BadRequestException);
    query.mockRejectedValueOnce(new Error('caída'));
    await expect(service.create(body)).rejects.toThrow('caída');
  });

  it('update cambia solo lo enviado', async () => {
    query
      .mockResolvedValueOnce({ rows: [sala] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ ...sala, floor: 2 }] });
    await expect(service.update(1, { floor: 2 })).resolves.toMatchObject({
      floor: 2,
    });
    expect(query).toHaveBeenNthCalledWith(2, expect.any(String), [
      '101',
      2,
      1,
      'DISPONIBLE',
      1,
    ]);
  });

  it('update acepta todos los campos y traduce errores', async () => {
    query
      .mockResolvedValueOnce({ rows: [sala] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [sala] });
    await service.update(1, {
      number: '102',
      floor: 2,
      type_id: 2,
      status: 'OCUPADA',
    });
    expect(query).toHaveBeenNthCalledWith(2, expect.any(String), [
      '102',
      2,
      2,
      'OCUPADA',
      1,
    ]);
    query
      .mockResolvedValueOnce({ rows: [sala] })
      .mockRejectedValueOnce({ code: '23505' });
    await expect(service.update(1, { number: '102' })).rejects.toThrow(
      ConflictException,
    );
  });

  it('setStatus cambia el estado y valida', async () => {
    query
      .mockResolvedValueOnce({ rows: [sala] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [{ ...sala, status: 'EN_MANTENIMIENTO' }],
      });
    await expect(
      service.setStatus(1, { status: 'EN_MANTENIMIENTO' }),
    ).resolves.toMatchObject({ status: 'EN_MANTENIMIENTO' });
    query.mockResolvedValueOnce({ rows: [sala] });
    await expect(service.setStatus(1, { status: 'ROTA' })).rejects.toThrow(
      BadRequestException,
    );
  });

  it('remove elimina, da 404 si no existe y 409 si tiene reservas', async () => {
    query.mockResolvedValueOnce({ rowCount: 1 });
    await expect(service.remove(1)).resolves.toBeUndefined();
    query.mockResolvedValueOnce({ rowCount: 0 });
    await expect(service.remove(9)).rejects.toThrow(NotFoundException);
    query.mockRejectedValueOnce({ code: '23503' });
    await expect(service.remove(1)).rejects.toThrow(ConflictException);
    query.mockRejectedValueOnce(new Error('caída'));
    await expect(service.remove(1)).rejects.toThrow('caída');
  });
});
