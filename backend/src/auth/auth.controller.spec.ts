jest.mock('@nestjs/jwt', () => ({ JwtService: class JwtService {} }));
import { BadRequestException } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import type { AuthenticatedRequest } from './auth.types';

describe('AuthController', () => {
  const login = jest.fn().mockResolvedValue({ access_token: 't' });
  const controller = new AuthController({ login } as unknown as AuthService);

  it('rechaza un cuerpo sin password', () => {
    expect(() => controller.login({ email: 'a@a.com' })).toThrow(
      BadRequestException,
    );
  });

  it('delega el login en el servicio', async () => {
    await expect(
      controller.login({ email: 'a@a.com', password: 'x' }),
    ).resolves.toEqual({
      access_token: 't',
    });
  });

  it('me devuelve los datos del token', () => {
    const user = { sub: 1, email: 'a@a.com', role: 'HUESPED' };
    expect(controller.me({ user } as unknown as AuthenticatedRequest)).toBe(
      user,
    );
  });
});
