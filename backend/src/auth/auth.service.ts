import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { compare } from 'bcryptjs';
import { DatabaseService } from '../database/database.service';
import { JwtPayload, Rol } from './auth.types';

interface UserRow {
  id: number;
  email: string;
  name: string;
  role: Rol;
  password_hash: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly db: DatabaseService,
    private readonly jwt: JwtService,
  ) {}

  async login(email: string, password: string) {
    const { rows } = await this.db.query<UserRow>(
      'SELECT id, email, name, role, password_hash FROM users WHERE email = $1',
      [email.toLowerCase()],
    );
    const user = rows[0];
    const valida = user ? await compare(password, user.password_hash) : false;
    if (!user || !valida) {
      throw new UnauthorizedException('Credenciales inválidas');
    }
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
    };
    return {
      access_token: await this.jwt.signAsync(payload),
      role: user.role,
      name: user.name,
    };
  }
}
