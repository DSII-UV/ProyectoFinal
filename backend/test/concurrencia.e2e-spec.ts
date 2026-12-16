/**
 * RF-09 Concurrencia contra PostgreSQL real.
 * Varias reservas de la misma habitación y fechas llegan a la vez: solo una
 * se confirma. Lo garantiza la restricción reservations_sin_cruce
 * (migración 005), no solo la validación previa del servicio.
 *
 * El token se simula igual que en reservas.e2e-spec.ts (Jest en Node < 24
 * no puede cargar @nestjs/jwt, que es ESM).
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
import { DatabaseService } from './../src/database/database.service';

// Las peticiones simultáneas pueden tardar más en un runner de CI lento.
jest.setTimeout(30000);

describe('Concurrencia RF-09 (e2e, PostgreSQL)', () => {
  let app: INestApplication<App>;
  let db: DatabaseService;
  const huespedes: number[] = [];

  const token = (sub: number) =>
    `Bearer ${Buffer.from(JSON.stringify({ sub, email: `c${sub}@concurrencia.e2e.test`, role: 'HUESPED' })).toString('base64url')}`;
  const enDias = (dias: number) => {
    const d = new Date(Date.now() - 5 * 3600 * 1000);
    d.setUTCDate(d.getUTCDate() + dias);
    return d.toISOString().slice(0, 10);
  };
  const reservar = (sub: number, body: object) =>
    request(app.getHttpServer())
      .post('/reservas')
      .set('Authorization', token(sub))
      .send(body);
  const idHabitacion = async (numero: string) =>
    (
      await db.query<{ id: number }>('SELECT id FROM rooms WHERE number = $1', [
        numero,
      ])
    ).rows[0].id;
  const activasEn = async (roomId: number, llegada: string) =>
    Number(
      (
        await db.query<{ n: string }>(
          `SELECT count(*) AS n FROM reservations
           WHERE room_id = $1 AND check_in = $2
             AND status IN ('PENDIENTE', 'CONFIRMADA', 'EN_CURSO')`,
          [roomId, llegada],
        )
      ).rows[0].n,
    );

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    db = app.get(DatabaseService);

    for (let i = 1; i <= 10; i++) {
      const { rows } = await db.query<{ id: number }>(
        `INSERT INTO users (email, password_hash, name, role)
         VALUES ($1, 'sin-uso', $2, 'HUESPED')
         ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [`huesped${i}@concurrencia.e2e.test`, `Huésped ${i}`],
      );
      huespedes.push(rows[0].id);
    }
  });

  afterAll(async () => {
    await db.query(
      `DELETE FROM reservations WHERE created_by IN
         (SELECT id FROM users WHERE email LIKE '%@concurrencia.e2e.test')`,
    );
    await db.query(
      `DELETE FROM users WHERE email LIKE '%@concurrencia.e2e.test'`,
    );
    await app.close();
  });

  it('dos reservas simultáneas de la misma habitación y fechas: solo una se confirma', async () => {
    const id = await idHabitacion('301');
    const body = {
      habitacionId: id,
      llegada: enDias(200),
      salida: enDias(203),
      huespedes: 2,
    };

    const respuestas = await Promise.all([
      reservar(huespedes[0], body),
      reservar(huespedes[1], body),
    ]);

    expect(respuestas.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await activasEn(id, body.llegada)).toBe(1);
  });

  it('diez reservas simultáneas que se cruzan: exactamente una gana', async () => {
    const id = await idHabitacion('302');
    const respuestas = await Promise.all(
      huespedes.map((sub, i) =>
        reservar(sub, {
          habitacionId: id,
          // Rangos distintos pero todos se cruzan en la noche del día 211.
          llegada: enDias(210 - (i % 3)),
          salida: enDias(212 + (i % 2)),
          huespedes: 1,
        }),
      ),
    );

    const estados = respuestas.map((r) => r.status);
    expect(estados.filter((s) => s === 201)).toHaveLength(1);
    expect(estados.filter((s) => s === 409)).toHaveLength(9);
    const { rows } = await db.query<{ n: string }>(
      `SELECT count(*) AS n FROM reservations
       WHERE room_id = $1 AND status = 'PENDIENTE'`,
      [id],
    );
    expect(Number(rows[0].n)).toBe(1);
  });

  it('reservas simultáneas por tipo: cada una recibe una habitación distinta', async () => {
    const { rows } = await db.query<{ id: number }>(
      `SELECT id FROM room_types WHERE name = 'Sencilla'`,
    );
    const body = {
      tipoId: rows[0].id,
      llegada: enDias(220),
      salida: enDias(222),
      huespedes: 1,
    };

    const respuestas = await Promise.all(
      huespedes.slice(0, 4).map((sub) => reservar(sub, body)),
    );

    expect(respuestas.map((r) => r.status)).toEqual([201, 201, 201, 201]);
    const habitaciones = respuestas.map(
      (r) => (r.body as { habitacion: { id: number } }).habitacion.id,
    );
    expect(new Set(habitaciones).size).toBe(4);
  });

  it('la base rechaza el cruce aunque se salte la validación del servicio', async () => {
    const id = await idHabitacion('303');
    const insertar = (codigo: string) =>
      db.query(
        `INSERT INTO reservations (code, room_id, created_by, guest_name,
           guest_email, guests, check_in, check_out, nights, nightly_rate, total)
         VALUES ($1, $2, $3, 'Directo', 'directo@x.com', 1, $4, $5, 2, 1, 2)`,
        [codigo, id, huespedes[0], enDias(230), enDias(232)],
      );

    await insertar('HB-RF09A1');
    await expect(insertar('HB-RF09A2')).rejects.toMatchObject({
      code: '23P01',
    });

    // Una reserva cancelada ya no bloquea las fechas.
    await db.query(
      `UPDATE reservations SET status = 'CANCELADA' WHERE code = 'HB-RF09A1'`,
    );
    await expect(insertar('HB-RF09A3')).resolves.toBeDefined();
  });
});
