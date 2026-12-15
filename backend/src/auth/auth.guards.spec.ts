jest.mock('@nestjs/jwt', () => ({ JwtService: class JwtService {} }));
import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { JwtAuthGuard } from './jwt-auth.guard';
import { RolesGuard } from './roles.guard';

const contexto = (req: object) =>
  ({
    getHandler: jest.fn(),
    getClass: jest.fn(),
    switchToHttp: () => ({ getRequest: () => req }),
  }) as unknown as ExecutionContext;

describe('JwtAuthGuard', () => {
  const verifyAsync = jest.fn();
  const guard = new JwtAuthGuard({ verifyAsync } as unknown as JwtService);

  it('rechaza si no hay token', async () => {
    await expect(guard.canActivate(contexto({ headers: {} }))).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('acepta un token válido y guarda el usuario', async () => {
    verifyAsync.mockResolvedValue({ sub: 1, role: 'HUESPED' });
    const req = { headers: { authorization: 'Bearer abc' } };
    await expect(guard.canActivate(contexto(req))).resolves.toBe(true);
    expect(req).toHaveProperty('user.role', 'HUESPED');
  });

  it('rechaza un token inválido', async () => {
    verifyAsync.mockRejectedValue(new Error('malo'));
    const req = { headers: { authorization: 'Bearer abc' } };
    await expect(guard.canActivate(contexto(req))).rejects.toThrow(
      UnauthorizedException,
    );
  });
});

describe('RolesGuard', () => {
  const getAllAndOverride = jest.fn();
  const guard = new RolesGuard({ getAllAndOverride } as unknown as Reflector);
  const req = { user: { role: 'HUESPED' } };

  it('deja pasar si la ruta no exige rol', () => {
    getAllAndOverride.mockReturnValue(undefined);
    expect(guard.canActivate(contexto(req))).toBe(true);
  });

  it('deja pasar si el rol es el requerido', () => {
    getAllAndOverride.mockReturnValue(['HUESPED']);
    expect(guard.canActivate(contexto(req))).toBe(true);
  });

  it('responde 403 si el rol no alcanza', () => {
    getAllAndOverride.mockReturnValue(['ADMINISTRADOR']);
    expect(() => guard.canActivate(contexto(req))).toThrow(ForbiddenException);
  });
});
