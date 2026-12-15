import { ConflictException, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { RoomTypesService } from './room-types.service';

describe('RoomTypesService', () => {
  const tipo = {
    id: 1,
    name: 'Sencilla',
    description: 'Individual',
    capacity: 1,
    nightly_rate: 120000,
    amenities: ['WiFi'],
    images: [],
  };
  let query: jest.Mock;
  let service: RoomTypesService;

  beforeEach(() => {
    query = jest.fn();
    service = new RoomTypesService({ query } as unknown as DatabaseService);
  });

  it('findAll lista los tipos', async () => {
    query.mockResolvedValue({ rows: [tipo] });
    await expect(service.findAll()).resolves.toEqual([tipo]);
  });

  it('findOne devuelve el tipo o 404', async () => {
    query.mockResolvedValueOnce({ rows: [tipo] });
    await expect(service.findOne(1)).resolves.toEqual(tipo);
    query.mockResolvedValueOnce({ rows: [] });
    await expect(service.findOne(9)).rejects.toThrow(NotFoundException);
  });

  it('create inserta con valores por defecto', async () => {
    query.mockResolvedValue({ rows: [tipo] });
    await expect(
      service.create({ name: 'Sencilla', capacity: 1, nightly_rate: 120000 }),
    ).resolves.toEqual(tipo);
    expect(query).toHaveBeenCalledWith(expect.any(String), [
      'Sencilla',
      '',
      1,
      120000,
      [],
      [],
    ]);
  });

  it('create acepta descripción, amenidades e imágenes', async () => {
    query.mockResolvedValue({ rows: [tipo] });
    await service.create({
      name: 'Doble',
      description: 'Dos personas',
      capacity: 2,
      nightly_rate: 200000,
      amenities: ['WiFi'],
      images: ['a.jpg'],
    });
    expect(query).toHaveBeenCalledWith(expect.any(String), [
      'Doble',
      'Dos personas',
      2,
      200000,
      ['WiFi'],
      ['a.jpg'],
    ]);
  });

  it('create traduce el nombre repetido a 409 y propaga otros errores', async () => {
    const body = { name: 'X', capacity: 1, nightly_rate: 1 };
    query.mockRejectedValueOnce({ code: '23505' });
    await expect(service.create(body)).rejects.toThrow(ConflictException);
    query.mockRejectedValueOnce(new Error('caída'));
    await expect(service.create(body)).rejects.toThrow('caída');
  });

  it('update cambia solo los campos enviados', async () => {
    query
      .mockResolvedValueOnce({ rows: [tipo] })
      .mockResolvedValueOnce({ rows: [{ ...tipo, capacity: 2 }] });
    await expect(service.update(1, { capacity: 2 })).resolves.toMatchObject({
      capacity: 2,
    });
    expect(query).toHaveBeenLastCalledWith(expect.any(String), [
      'Sencilla',
      'Individual',
      2,
      120000,
      ['WiFi'],
      [],
      1,
    ]);
  });

  it('update acepta todos los campos', async () => {
    query
      .mockResolvedValueOnce({ rows: [tipo] })
      .mockResolvedValueOnce({ rows: [tipo] });
    await service.update(1, {
      name: 'N',
      description: 'D',
      capacity: 3,
      nightly_rate: 5,
      amenities: ['TV'],
      images: ['i.jpg'],
    });
    expect(query).toHaveBeenLastCalledWith(expect.any(String), [
      'N',
      'D',
      3,
      5,
      ['TV'],
      ['i.jpg'],
      1,
    ]);
  });

  it('update traduce nombre repetido a 409 y propaga otros errores', async () => {
    query
      .mockResolvedValueOnce({ rows: [tipo] })
      .mockRejectedValueOnce({ code: '23505' });
    await expect(service.update(1, { name: 'Doble' })).rejects.toThrow(
      ConflictException,
    );
    query
      .mockResolvedValueOnce({ rows: [tipo] })
      .mockRejectedValueOnce(new Error('caída'));
    await expect(service.update(1, {})).rejects.toThrow('caída');
  });

  it('remove elimina, da 404 si no existe y 409 si tiene habitaciones', async () => {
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
