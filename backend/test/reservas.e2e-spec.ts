/**
 * RF-03 Reservas contra PostgreSQL real (migraciones + semilla).
 * En CI la base la levanta el job backend-e2e (services: postgres).
 *
 * El token se simula: Jest en Node < 24 no puede cargar @nestjs/jwt (ESM).
 * El "token" es el payload en base64url, así se prueban los guards por rol
 * sin depender de la firma.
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
import { cotizar } from './../src/reservas/tarifas';

type Rol = 'HUESPED' | 'RECEPCIONISTA' | 'ADMINISTRADOR';
type ReservaBody = {
  codigo: string;
  estado: string;
  total: number;
  noches: number;
  cargoCancelacion: number;
  habitacion: { id: number; numero: string };
  huesped: { nombre: string };
};

describe('Reservas RF-03 (e2e, PostgreSQL)', () => {
  let app: INestApplication<App>;
  let db: DatabaseService;
  const usuarios: Record<string, { sub: number; role: Rol }> = {};

  const http = () => request(app.getHttpServer());
  const token = (quien: string) =>
    `Bearer ${Buffer.from(JSON.stringify({ ...usuarios[quien], email: `${quien}@e2e.test` })).toString('base64url')}`;
  const enDias = (dias: number) => {
    const d = new Date(Date.now() - 5 * 3600 * 1000);
    d.setUTCDate(d.getUTCDate() + dias);
    return d.toISOString().slice(0, 10);
  };
  const habitacion = async (numero: string) =>
    (
      await db.query<{ id: number }>('SELECT id FROM rooms WHERE number = $1', [
        numero,
      ])
    ).rows[0].id;
  const reservar = (quien: string, body: object) =>
    http().post('/reservas').set('Authorization', token(quien)).send(body);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init(); // aplica las migraciones, incluida 003_reservas.sql
    db = app.get(DatabaseService);

    const crear: [string, Rol][] = [
      ['ana', 'HUESPED'],
      ['beto', 'HUESPED'],
      ['recepcion', 'RECEPCIONISTA'],
    ];
    for (const [nombre, role] of crear) {
      const { rows } = await db.query<{ id: number }>(
        `INSERT INTO users (email, password_hash, name, role)
         VALUES ($1, 'sin-uso', $2, $3)
         ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [`${nombre}@e2e.test`, nombre.toUpperCase(), role],
      );
      usuarios[nombre] = { sub: rows[0].id, role };
    }
  });

  afterAll(async () => {
    await db.query(
      `DELETE FROM reservations WHERE created_by IN (SELECT id FROM users WHERE email LIKE '%@e2e.test')`,
    );
    await db.query(`DELETE FROM users WHERE email LIKE '%@e2e.test'`);
    await db.query(`UPDATE rooms SET status = 'DISPONIBLE'`);
    await app.close();
  });

  it('pide sesión (401)', () => http().get('/reservas').expect(401));

  it('el huésped reserva un tipo: queda PENDIENTE, con código único y total = noches × tarifa (+ temporada)', async () => {
    const llegada = enDias(40);
    const salida = enDias(43);
    const res = await reservar('ana', {
      tipoId: 2,
      llegada,
      salida,
      huespedes: 2,
    }).expect(201);
    const r = res.body as ReservaBody;

    expect(r.codigo).toMatch(/^HB-[2-9A-HJKMNP-Z]{6}$/);
    expect(r.estado).toBe('PENDIENTE');
    expect(r.noches).toBe(3);
    expect(r.huesped.nombre).toBe('ANA');
    expect(r.total).toBe(cotizar(llegada, salida, 200000).total); // Doble = 200.000
  });

  it('no permite cruzar fechas en la misma habitación, pero sí reservas consecutivas', async () => {
    const id = await habitacion('101');
    const base = { habitacionId: id, huespedes: 1 };
    await reservar('ana', {
      ...base,
      llegada: enDias(60),
      salida: enDias(63),
    }).expect(201);

    const cruce = await reservar('beto', {
      ...base,
      llegada: enDias(62),
      salida: enDias(65),
    }).expect(409);
    expect((cruce.body as { message: string }).message).toMatch(
      /ya está reservada/,
    );

    // Sale el día 63 y el siguiente llega el 63: no se cruzan.
    await reservar('beto', {
      ...base,
      llegada: enDias(63),
      salida: enDias(64),
    }).expect(201);
  });

  it('al reservar por tipo asigna otra habitación libre si la primera está ocupada', async () => {
    const fechas = { llegada: enDias(70), salida: enDias(71), huespedes: 4 };
    const a = await reservar('ana', { tipoId: 3, ...fechas }).expect(201);
    const b = await reservar('beto', { tipoId: 3, ...fechas }).expect(201);
    expect((a.body as ReservaBody).habitacion.id).not.toBe(
      (b.body as ReservaBody).habitacion.id,
    );
  });

  it('una habitación en mantenimiento no se puede reservar (RF-04)', async () => {
    const id = await habitacion('102');
    await db.query(
      `UPDATE rooms SET status = 'EN_MANTENIMIENTO' WHERE id = $1`,
      [id],
    );
    await reservar('ana', {
      habitacionId: id,
      llegada: enDias(80),
      salida: enDias(81),
      huespedes: 1,
    }).expect(409);
  });

  it('valida capacidad (400) y fechas (400)', async () => {
    await reservar('ana', {
      tipoId: 1,
      llegada: enDias(90),
      salida: enDias(91),
      huespedes: 3,
    }).expect(400);
    await reservar('ana', {
      tipoId: 1,
      llegada: enDias(-1),
      salida: enDias(1),
      huespedes: 1,
    }).expect(400);
    await reservar('ana', {
      tipoId: 1,
      llegada: enDias(5),
      salida: enDias(5),
      huespedes: 1,
    }).expect(400);
  });

  it('recepción reserva para otra persona y la confirma; el huésped no puede cambiar estados', async () => {
    const res = await reservar('recepcion', {
      tipoId: 1,
      llegada: enDias(100),
      salida: enDias(102),
      huespedes: 1,
      nombreHuesped: 'Carla Ruiz',
      emailHuesped: 'carla@correo.com',
    }).expect(201);
    const { codigo } = res.body as ReservaBody;

    await http()
      .patch(`/reservas/${codigo}/estado`)
      .set('Authorization', token('ana'))
      .send({ estado: 'CONFIRMADA' })
      .expect(403);

    const ok = await http()
      .patch(`/reservas/${codigo}/estado`)
      .set('Authorization', token('recepcion'))
      .send({ estado: 'CONFIRMADA' })
      .expect(200);
    expect((ok.body as ReservaBody).estado).toBe('CONFIRMADA');
  });

  it('recorre el ciclo Pendiente → Confirmada → En curso → Finalizada y no deja saltos', async () => {
    const res = await reservar('ana', {
      tipoId: 1,
      llegada: enDias(110),
      salida: enDias(111),
      huespedes: 1,
    }).expect(201);
    const { codigo } = res.body as ReservaBody;
    const estado = (e: string) =>
      http()
        .patch(`/reservas/${codigo}/estado`)
        .set('Authorization', token('recepcion'))
        .send({ estado: e });

    await estado('FINALIZADA').expect(409); // PENDIENTE → FINALIZADA no
    await estado('CONFIRMADA').expect(200);
    await estado('EN_CURSO').expect(200);
    await estado('FINALIZADA').expect(200);
    await http()
      .patch(`/reservas/${codigo}/cancelar`)
      .set('Authorization', token('ana'))
      .expect(409);
  });

  it('cada huésped ve solo sus reservas; recepción las ve todas', async () => {
    const res = await reservar('ana', {
      tipoId: 1,
      llegada: enDias(120),
      salida: enDias(121),
      huespedes: 1,
    }).expect(201);
    const { codigo } = res.body as ReservaBody;

    await http()
      .get(`/reservas/${codigo}`)
      .set('Authorization', token('beto'))
      .expect(404);
    await http()
      .get(`/reservas/${codigo}`)
      .set('Authorization', token('recepcion'))
      .expect(200);

    const deAna = await http()
      .get('/reservas')
      .set('Authorization', token('ana'))
      .expect(200);
    const todas = await http()
      .get('/reservas')
      .set('Authorization', token('recepcion'))
      .expect(200);
    expect((deAna.body as unknown[]).length).toBeLessThan(
      (todas.body as unknown[]).length,
    );
  });

  it('cancelar con más de 48 h de anticipación no tiene cargo y libera la habitación', async () => {
    const id = await habitacion('103');
    const fechas = {
      habitacionId: id,
      llegada: enDias(130),
      salida: enDias(132),
      huespedes: 1,
    };
    const res = await reservar('ana', fechas).expect(201);
    const { codigo } = res.body as ReservaBody;

    const cancelada = await http()
      .patch(`/reservas/${codigo}/cancelar`)
      .set('Authorization', token('ana'))
      .expect(200);
    expect(cancelada.body).toMatchObject({
      estado: 'CANCELADA',
      cargoCancelacion: 0,
    });

    await reservar('beto', fechas).expect(201); // la habitación quedó libre
  });

  it('no se puede borrar una habitación con reservas (RF-04)', async () => {
    const id = await habitacion('101');
    await db.query(
      `INSERT INTO users (email, password_hash, name, role)
       VALUES ('admin@e2e.test', 'sin-uso', 'ADMIN', 'ADMINISTRADOR')
       ON CONFLICT (email) DO NOTHING`,
    );
    const { rows } = await db.query<{ id: number }>(
      `SELECT id FROM users WHERE email = 'admin@e2e.test'`,
    );
    usuarios.admin = { sub: rows[0].id, role: 'ADMINISTRADOR' };
    await http()
      .delete(`/rooms/${id}`)
      .set('Authorization', token('admin'))
      .expect(409);
  });
});
