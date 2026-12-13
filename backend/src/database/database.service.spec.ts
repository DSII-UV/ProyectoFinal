import { buildPoolConfig } from './database.service';

describe('buildPoolConfig', () => {
  it('usa DATABASE_URL cuando existe (Neon)', () => {
    const config = buildPoolConfig({
      DATABASE_URL: 'postgres://u:p@h/db',
      DB_SSL: 'true',
    });
    expect(config.connectionString).toBe('postgres://u:p@h/db');
    expect(config.ssl).toEqual({ rejectUnauthorized: false });
  });

  it('usa las variables DB_* en local y sin SSL', () => {
    const config = buildPoolConfig({
      DB_HOST: 'db',
      DB_PORT: '5432',
      DB_USER: 'hotel',
      DB_PASSWORD: '',
      DB_NAME: 'hotel',
    });
    expect(config).toEqual({
      host: 'db',
      port: 5432,
      user: 'hotel',
      password: undefined,
      database: 'hotel',
      ssl: undefined,
    });
  });

  it('aplica valores por defecto', () => {
    const config = buildPoolConfig({});
    expect(config.host).toBe('localhost');
    expect(config.port).toBe(5432);
  });
});
