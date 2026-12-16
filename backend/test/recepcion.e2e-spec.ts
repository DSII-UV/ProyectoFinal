/**
 * RF-06 Recepción contra PostgreSQL real: check-in, consumos, cambio de
 * habitación, check-out y cuenta en PDF.
 * El token se simula como en reservas.e2e-spec.ts (Jest en Node < 24 no
 * puede cargar @nestjs/jwt, que es ESM).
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

type Rol = 'HUESPED' | 'RECEPCIONISTA';

describe('Recepción RF-06 (e2e, PostgreSQL)', () => {
  let app: INestApplication<App>;
  let db: DatabaseService;
  const usuarios: Record<string, { sub: number; role: Rol }> = {};

  const http = () => request(app.getHttpServer());
  const token = (quien: string) =>
    `Bearer ${Buffer.from(JSON.stringify({ ...usuarios[quien], email: `${quien}@recepcion.e2e.test` })).toString('base64url')}`;
  const hoy = (dias = 0) => {
    const d = new Date(Date.now() - 5 * 3600 * 1000);
    d.setUTCDate(d.getUTCDate() + dias);
    return d.toISOString().slice(0, 10);
  };
  const idHabitacion = async (numero: string) =>
    (
      await db.query<{ id: number }>('SELECT id FROM rooms WHERE number = $1', [
        numero,
      ])
    ).rows[0].id;
  const estadoHabitacion = async (id: number) =>
    (
      await db.query<{ status: string }>(
        'SELECT status FROM rooms WHERE id = $1',
        [id],
      )
    ).rows[0].status;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    db = app.get(DatabaseService);
    const crear: [string, Rol][] = [
      ['carla', 'HUESPED'],
      ['otro', 'HUESPED'],
      ['recepcion', 'RECEPCIONISTA'],
    ];
    for (const [nombre, role] of crear) {
      const { rows } = await db.query<{ id: number }>(
        `INSERT INTO users (email, password_hash, name, role)
         VALUES ($1, 'sin-uso', $2, $3)
         ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [`${nombre}@recepcion.e2e.test`, nombre.toUpperCase(), role],
      );
      usuarios[nombre] = { sub: rows[0].id, role };
    }
  });

  afterAll(async () => {
    await db.query(
      `DELETE FROM consumptions WHERE reservation_id IN (SELECT x.id FROM reservations x
         JOIN users u ON u.id = x.created_by WHERE u.email LIKE '%@recepcion.e2e.test')`,
    );
    await db.query(
      `DELETE FROM reservations WHERE created_by IN
         (SELECT id FROM users WHERE email LIKE '%@recepcion.e2e.test')`,
    );
    await db.query(`DELETE FROM users WHERE email LIKE '%@recepcion.e2e.test'`);
    await db.query(`UPDATE rooms SET status = 'DISPONIBLE'`);
    await app.close();
  });

  it('estadía completa: check-in, consumo, cambio de habitación, check-out y cuenta en PDF', async () => {
    const h1 = await idHabitacion('204');
    const h2 = await idHabitacion('205');
    const creada = await http()
      .post('/reservas')
      .set('Authorization', token('carla'))
      .send({ habitacionId: h1, llegada: hoy(), salida: hoy(2), huespedes: 2 })
      .expect(201);
    const codigo = (creada.body as { codigo: string }).codigo;
    const reservaId = (creada.body as { id: number }).id;

    // El huésped no puede hacer el check-in.
    await http()
      .post(`/recepcion/${codigo}/check-in`)
      .set('Authorization', token('carla'))
      .expect(403);

    const checkIn = await http()
      .post(`/recepcion/${codigo}/check-in`)
      .set('Authorization', token('recepcion'))
      .expect(201);
    expect(checkIn.body).toMatchObject({ estado: 'EN_CURSO' });
    expect(await estadoHabitacion(h1)).toBe('OCUPADA');

    const { rows } = await db.query<{ id: number }>(
      `SELECT id FROM items WHERE name = 'Cerveza'`,
    );
    await http()
      .post('/consumptions')
      .set('Authorization', token('recepcion'))
      .send({
        room_id: h1,
        item_id: rows[0].id,
        quantity: 2,
        reservation_id: reservaId,
      })
      .expect(201);

    const cambio = await http()
      .patch(`/recepcion/${codigo}/habitacion`)
      .set('Authorization', token('recepcion'))
      .send({ habitacionId: h2 })
      .expect(200);
    expect(cambio.body).toMatchObject({ habitacion: { numero: '205' } });
    expect(await estadoHabitacion(h1)).toBe('EN_LIMPIEZA');
    expect(await estadoHabitacion(h2)).toBe('OCUPADA');

    const total = (creada.body as { total: number }).total;
    const salida = await http()
      .post(`/recepcion/${codigo}/check-out`)
      .set('Authorization', token('recepcion'))
      .expect(201);
    expect(salida.body).toMatchObject({
      reserva: { estado: 'FINALIZADA' },
      totalConsumos: 16000,
      total: total + 16000,
    });
    expect(await estadoHabitacion(h2)).toBe('EN_LIMPIEZA');

    // El huésped ve su cuenta y la descarga en PDF; otro huésped no.
    await http()
      .get(`/recepcion/${codigo}/cuenta`)
      .set('Authorization', token('carla'))
      .expect(200);
    await http()
      .get(`/recepcion/${codigo}/cuenta`)
      .set('Authorization', token('otro'))
      .expect(404);
    const pdf = await http()
      .get(`/recepcion/${codigo}/cuenta.pdf`)
      .set('Authorization', token('recepcion'))
      .buffer(true)
      .parse((res, cb) => {
        const partes: Buffer[] = [];
        res.on('data', (p: Buffer) => partes.push(p));
        res.on('end', () => cb(null, Buffer.concat(partes)));
      })
      .expect(200)
      .expect('Content-Type', /application\/pdf/);
    expect((pdf.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('no permite el check-in antes del día de llegada', async () => {
    const h = await idHabitacion('206');
    const futura = await http()
      .post('/reservas')
      .set('Authorization', token('carla'))
      .send({ habitacionId: h, llegada: hoy(5), salida: hoy(6), huespedes: 1 })
      .expect(201);
    await http()
      .post(`/recepcion/${(futura.body as { codigo: string }).codigo}/check-in`)
      .set('Authorization', token('recepcion'))
      .expect(409);
  });
});
