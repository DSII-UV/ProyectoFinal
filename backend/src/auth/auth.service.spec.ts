jest.mock('@nestjs/jwt', () => ({ JwtService: class JwtService {} }));
import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { hashSync } from 'bcryptjs';
import { DatabaseService } from '../database/database.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  const user = {
    id: 1,
    email: 'admin@hotelbahia.com',
    name: 'Admin',
    role: 'ADMINISTRADOR',
    password_hash: hashSync('secreta', 4),
  };
  let query: jest.Mock;
  let service: AuthService;

  beforeEach(() => {
    query = jest.fn();
    const jwt = { signAsync: jest.fn().mockResolvedValue('token-falso') };
    service = new AuthService(
      { query } as unknown as DatabaseService,
      jwt as unknown as JwtService,
    );
  });

  it('devuelve token con credenciales correctas', async () => {
    query.mockResolvedValue({ rows: [user] });
    const res = await service.login('Admin@HotelBahia.com', 'secreta');
    expect(res).toEqual({
      access_token: 'token-falso',
      role: 'ADMINISTRADOR',
      name: 'Admin',
    });
    expect(query).toHaveBeenCalledWith(expect.any(String), [
      'admin@hotelbahia.com',
    ]);
  });

  it('rechaza una contraseña incorrecta', async () => {
    query.mockResolvedValue({ rows: [user] });
    await expect(service.login(user.email, 'otra')).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('rechaza un correo que no existe', async () => {
    query.mockResolvedValue({ rows: [] });
    await expect(service.login('no@existe.com', 'x')).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
