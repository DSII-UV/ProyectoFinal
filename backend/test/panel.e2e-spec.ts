/**
 * RF-07 Panel administrativo contra PostgreSQL real.
 * El token se simula como en reservas.e2e-spec.ts.
 */
jest.mock('@nestjs/jwt', () => {
  class JwtService {
    verifyAsync(token: string) {
      return Promise.resolve(
        JSON.parse(Buffer.from(token, 'base64url').toString('utf8')) as object,
      );
    }
  }
  class JwtModule {
    static registerAsync() {
      return {
        module: JwtModule,
        providers: [JwtService],
        exports: [JwtService],
      };
    }
  }
  return { JwtService, JwtModule };
});

import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';

describe('Panel RF-07 (e2e, PostgreSQL)', () => {
  let app: INestApplication<App>;
  const token = (role: string) =>
    `Bearer ${Buffer.from(JSON.stringify({ sub: 1, email: 'panel@e2e.test', role })).toString('base64url')}`;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(() => app.close());

  it('solo el administrador ve el panel', async () => {
    await request(app.getHttpServer()).get('/panel').expect(401);
    await request(app.getHttpServer())
      .get('/panel')
      .set('Authorization', token('RECEPCIONISTA'))
      .expect(403);
  });

  it('devuelve ocupación diaria del mes, ingresos de 12 meses y reservas por estado', async () => {
    const res = await request(app.getHttpServer())
      .get('/panel?mes=2026-02')
      .set('Authorization', token('ADMINISTRADOR'))
      .expect(200);
    const body = res.body as {
      hoy: { habitaciones: number };
      ocupacionDiaria: unknown[];
      ingresosPorMes: { mes: string }[];
      reservasPorEstado: Record<string, number>;
    };
    expect(body.hoy.habitaciones).toBeGreaterThanOrEqual(15);
    expect(body.ocupacionDiaria).toHaveLength(28);
    expect(body.ingresosPorMes.map((m) => m.mes)).toEqual(
      Array.from(
        { length: 12 },
        (_, i) => `2026-${String(i + 1).padStart(2, '0')}`,
      ),
    );
    expect(Object.keys(body.reservasPorEstado)).toEqual([
      'PENDIENTE',
      'CONFIRMADA',
      'EN_CURSO',
      'FINALIZADA',
      'CANCELADA',
    ]);
  });

  it('400 si el mes no es válido', () =>
    request(app.getHttpServer())
      .get('/panel?mes=2026-13')
      .set('Authorization', token('ADMINISTRADOR'))
      .expect(400));
});
