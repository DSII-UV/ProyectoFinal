/**
 * RF-01 Catálogo contra PostgreSQL real (migraciones + semilla).
 * En CI la base la levanta el job backend-e2e (services: postgres).
 * En local: docker compose up db  y  DB_PORT=5433 DB_USER=hotel ... npm run test:e2e
 */
// El catálogo es público: no necesita JWT real. Se simula @nestjs/jwt igual que
// en app.e2e-spec.ts (Jest en Node < 24 no puede cargar ese paquete ESM).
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
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { DatabaseService } from './../src/database/database.service';

describe('Catálogo RF-01 (e2e, PostgreSQL)', () => {
  let app: INestApplication<App>;
  let db: DatabaseService;
  const http = () => request(app.getHttpServer());

  const enDias = (dias: number) => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + dias);
    return d.toISOString().slice(0, 10);
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init(); // aplica 001_init.sql y 002_catalogo_imagenes.sql
    db = app.get(DatabaseService);
  });

  afterAll(async () => {
    await db.query(`UPDATE rooms SET status = 'DISPONIBLE'`);
    await app.close();
  });

  it('lista los 3 tipos de la semilla con sus 15 habitaciones e imágenes', async () => {
    const res = await http().get('/catalogo').expect(200);
    const tipos = res.body as {
      nombre: string;
      imagenes: string[];
      habitacionesLibres: number;
    }[];

    expect(tipos.map((t) => t.nombre)).toEqual(['Sencilla', 'Doble', 'Suite']);
    expect(tipos.reduce((s, t) => s + t.habitacionesLibres, 0)).toBe(15);
    tipos.forEach((t) => expect(t.imagenes.length).toBeGreaterThan(0));
  });

  it('filtra por huéspedes y precio', async () => {
    const res = await http()
      .get('/catalogo?huespedes=2&precioMax=250000')
      .expect(200);
    expect((res.body as { nombre: string }[]).map((t) => t.nombre)).toEqual([
      'Doble',
    ]);
  });

  it('con fechas calcula las noches y el subtotal', async () => {
    const res = await http()
      .get(`/catalogo?llegada=${enDias(10)}&salida=${enDias(13)}&huespedes=4`)
      .expect(200);
    expect(res.body).toEqual([
      expect.objectContaining({
        nombre: 'Suite',
        noches: 3,
        subtotal: 1140000,
      }),
    ]);
  });

  it('una habitación en mantenimiento no cuenta como libre', async () => {
    await db.query(
      `UPDATE rooms SET status = 'EN_MANTENIMIENTO'
       WHERE type_id = (SELECT id FROM room_types WHERE name = 'Suite')`,
    );
    const res = await http()
      .get(`/catalogo?llegada=${enDias(10)}&salida=${enDias(12)}`)
      .expect(200);
    expect((res.body as { nombre: string }[]).map((t) => t.nombre)).toEqual([
      'Sencilla',
      'Doble',
    ]);
  });

  it('responde 400 con filtros inválidos y 404 con un tipo inexistente', async () => {
    await http().get('/catalogo?huespedes=0').expect(400);
    await http()
      .get(`/catalogo?llegada=${enDias(5)}`)
      .expect(400);
    await http().get('/catalogo/9999').expect(404);
    await http().get('/catalogo/abc').expect(400);
  });
});
