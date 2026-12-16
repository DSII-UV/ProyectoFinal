jest.mock('@nestjs/jwt', () => {
  class JwtService {}
  class JwtModule {
    static registerAsync() {
      return {
        module: JwtModule,
        providers: [{ provide: JwtService, useValue: {} }],
        exports: [JwtService],
      };
    }
  }
  return { JwtService, JwtModule };
});

import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { DatabaseService } from './../src/database/database.service';

describe('Operación (e2e)', () => {
  let app: INestApplication<App>;
  const db = { query: jest.fn().mockResolvedValue({ rows: [] }) };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(DatabaseService)
      .useValue(db)
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health responde 200', () => {
    return request(app.getHttpServer())
      .get('/health')
      .expect(200)
      .expect((res) =>
        expect(res.body).toMatchObject({ status: 'ok', database: 'up' }),
      );
  });

  it('GET /health responde 503 si cae la base de datos', () => {
    db.query.mockRejectedValueOnce(new Error('caída'));
    return request(app.getHttpServer()).get('/health').expect(503);
  });

  it('GET /version responde la versión', () => {
    return request(app.getHttpServer())
      .get('/version')
      .expect(200)
      .expect((res) => expect(res.body).toHaveProperty('commit'));
  });

  it('GET /metrics expone métricas Prometheus con las peticiones por ruta', async () => {
    await request(app.getHttpServer()).get('/version').expect(200);
    const res = await request(app.getHttpServer()).get('/metrics').expect(200);
    expect(res.headers['content-type']).toContain('text/plain');
    expect(res.text).toMatch(
      /http_requests_total\{method="GET",route="\/version",status="200"\} \d+/,
    );
    expect(res.text).toContain('process_resident_memory_bytes');
  });
});
