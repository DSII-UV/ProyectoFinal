import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { hash } from 'bcryptjs';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class UsersSeedService implements OnApplicationBootstrap {
  private readonly logger = new Logger(UsersSeedService.name);

  constructor(private readonly db: DatabaseService) {}

  async onApplicationBootstrap(): Promise<void> {
    const password = process.env.SEED_PASSWORD;
    if (!password) {
      this.logger.warn('SEED_PASSWORD no definida: sin usuarios semilla');
      return;
    }
    const passwordHash = await hash(password, 10);
    const usuarios = [
      ['huesped@hotelbahia.com', 'Huésped Demo', 'HUESPED'],
      ['recepcion@hotelbahia.com', 'Recepción Demo', 'RECEPCIONISTA'],
      ['admin@hotelbahia.com', 'Administrador Demo', 'ADMINISTRADOR'],
    ];
    for (const [email, name, role] of usuarios) {
      await this.db.query(
        `INSERT INTO users (email, password_hash, name, role)
         VALUES ($1, $2, $3, $4) ON CONFLICT (email) DO NOTHING`,
        [email, passwordHash, name, role],
      );
    }
  }
}
