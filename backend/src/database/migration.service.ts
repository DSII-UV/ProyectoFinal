import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { DatabaseService } from './database.service';

@Injectable()
export class MigrationService implements OnModuleInit {
  private readonly logger = new Logger(MigrationService.name);

  constructor(private readonly db: DatabaseService) {}

  async onModuleInit(): Promise<void> {
    const dir = join(process.cwd(), 'migrations');
    await this.db.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
         name TEXT PRIMARY KEY,
         applied_at TIMESTAMPTZ NOT NULL DEFAULT now())`,
    );
    const { rows } = await this.db.query<{ name: string }>(
      'SELECT name FROM schema_migrations',
    );
    const aplicadas = new Set(rows.map((r) => r.name));

    const archivos = readdirSync(dir)
      .filter((f) => f.endsWith('.sql'))
      .sort();
    for (const archivo of archivos) {
      if (aplicadas.has(archivo)) continue;
      await this.db.query(readFileSync(join(dir, archivo), 'utf8'));
      await this.db.query('INSERT INTO schema_migrations (name) VALUES ($1)', [
        archivo,
      ]);
      this.logger.log(`Migración aplicada: ${archivo}`);
    }
  }
}
