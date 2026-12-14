import { BadRequestException } from '@nestjs/common';
import { CatalogoController } from './catalogo.controller';
import { CatalogoService } from './catalogo.service';

describe('CatalogoController (RF-01)', () => {
  const service = {
    listar: jest.fn().mockResolvedValue([]),
    detalle: jest.fn().mockResolvedValue({ id: 1 }),
  };
  const controller = new CatalogoController(
    service as unknown as CatalogoService,
  );

  beforeEach(() => jest.clearAllMocks());

  it('pasa los filtros ya validados al servicio', async () => {
    await controller.listar({ huespedes: '2', precioMax: '200000' });
    expect(service.listar).toHaveBeenCalledWith(
      expect.objectContaining({ huespedes: 2, precioMax: 200000 }),
    );
  });

  it('no llama al servicio si un filtro es inválido', () => {
    expect(() => controller.listar({ huespedes: 'muchos' })).toThrow(
      BadRequestException,
    );
    expect(service.listar).not.toHaveBeenCalled();
  });

  it('detalle delega en el servicio', async () => {
    await expect(controller.detalle(1)).resolves.toEqual({ id: 1 });
    expect(service.detalle).toHaveBeenCalledWith(1);
  });
});
