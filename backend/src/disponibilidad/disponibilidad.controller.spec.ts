// Igual que en auth.guards.spec.ts: Jest en Node < 24 no carga @nestjs/jwt (ESM).
jest.mock('@nestjs/jwt', () => ({ JwtService: class JwtService {} }));
import { BadRequestException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ROLES_KEY } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { DisponibilidadController } from './disponibilidad.controller';
import { DisponibilidadService } from './disponibilidad.service';

describe('DisponibilidadController (RF-02)', () => {
  const service = {
    libres: jest.fn().mockResolvedValue([]),
    calendario: jest.fn().mockResolvedValue({}),
  };
  const controller = new DisponibilidadController(
    service as unknown as DisponibilidadService,
  );

  beforeEach(() => jest.clearAllMocks());

  it('libres valida los filtros antes de llamar al servicio', async () => {
    await controller.libres({
      llegada: '2099-01-10',
      salida: '2099-01-12',
      huespedes: '2',
    });
    expect(service.libres).toHaveBeenCalledWith(
      expect.objectContaining({
        llegada: '2099-01-10',
        salida: '2099-01-12',
        huespedes: 2,
      }),
    );
    expect(() =>
      controller.libres({ llegada: '2099-01-12', salida: '2099-01-10' }),
    ).toThrow(BadRequestException);
  });

  it('calendario usa el mes pedido o el actual', async () => {
    await controller.calendario('2027-01');
    expect(service.calendario).toHaveBeenCalledWith(
      '2027-01',
      expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    );
    await controller.calendario();
    const [mes, hoy] = service.calendario.mock.calls[1] as [string, string];
    expect(hoy.startsWith(mes)).toBe(true);
    expect(() => controller.calendario('enero')).toThrow(BadRequestException);
  });

  it('el calendario está protegido: JWT + rol de recepción o administración', () => {
    const reflector = new Reflector();
    const metodo = Object.getOwnPropertyDescriptor(
      DisponibilidadController.prototype,
      'calendario',
    )?.value as () => unknown;
    expect(reflector.get(GUARDS_METADATA, metodo)).toEqual([
      JwtAuthGuard,
      RolesGuard,
    ]);
    expect(reflector.get(ROLES_KEY, metodo)).toEqual([
      'RECEPCIONISTA',
      'ADMINISTRADOR',
    ]);
  });

  it('la lista de libres es pública (sin guards)', () => {
    const metodo = Object.getOwnPropertyDescriptor(
      DisponibilidadController.prototype,
      'libres',
    )?.value as () => unknown;
    expect(new Reflector().get(GUARDS_METADATA, metodo)).toBeUndefined();
  });
});
