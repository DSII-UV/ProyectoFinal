import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Pool, PoolConfig, QueryResult, QueryResultRow } from 'pg';

/**
 * Configuración del pool a partir de variables de entorno.
 * - En la nube (Neon/Render) se usa DATABASE_URL.
 * - En local (compose) se usan DB_HOST, DB_PORT, DB_USER, DB_PASSWORD y DB_NAME.
 * DB_SSL=true activa SSL (Neon lo exige).
 */
export function buildPoolConfig(
  env: NodeJS.ProcessEnv = process.env,
): PoolConfig {
  const ssl = env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined;
  if (env.DATABASE_URL) {
    return { connectionString: env.DATABASE_URL, ssl };
  }
  return {
    host: env.DB_HOST ?? 'localhost',
    port: Number(env.DB_PORT ?? 5432),
    user: env.DB_USER,
    password: env.DB_PASSWORD || undefined,
    database: env.DB_NAME,
    ssl,
  };
}

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);
  private readonly pool = new Pool(buildPoolConfig());

  constructor() {
    // Sin este manejador, una conexión inactiva que se cae tumba todo el proceso.
    this.pool.on('error', (error) => {
      this.logger.error(`Error en el pool de PostgreSQL: ${error.message}`);
    });
  }

  async onModuleInit(): Promise<void> {
    const intentos = 15;
    for (let intento = 1; intento <= intentos; intento++) {
      try {
        await this.pool.query('SELECT 1');
        return;
      } catch (error) {
        if (intento === intentos) {
          throw error;
        }
        this.logger.warn(
          `Base de datos no disponible (intento ${intento}/${intentos})`,
        );
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }
  }

  query<T extends QueryResultRow>(
    sql: string,
    params: unknown[] = [],
  ): Promise<QueryResult<T>> {
    return this.pool.query<T>(sql, params);
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}
