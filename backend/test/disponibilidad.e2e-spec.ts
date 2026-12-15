/**
 * RF-02 Disponibilidad y calendario contra PostgreSQL real, con reservas
 * reales en la tabla de RF-03 (migración 003). Al final borra solo las suyas.
 */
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
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { DatabaseService } from './../src/database/database.service';

describe('Disponibilidad RF-02 (e2e, PostgreSQL)', () => {
  let app: INestApplication<App>;
  let db: DatabaseService;
  const idsInsertados: number[] = [];
  const http = () => request(app.getHttpServer());

  const enDias = (n: number) => {
    const d = new Date(Date.now() - 5 * 3600 * 1000); // hoy en Colombia
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };
  // Fechas lejanas para no cruzarse con las de reservas.e2e-spec.ts
  const LLEGADA = enDias(200);
  const SALIDA = enDias(203);

  const idHabitacion = async (numero: string) =>
    (
      await db.query<{ id: number }>('SELECT id FROM rooms WHERE number = $1', [
        numero,
      ])
    ).rows[0].id;

  const reservar = async (numero: string, estado: string) => {
    const { rows } = await db.query<{ id: number }>(
      `INSERT INTO reservations (code, room_id, guest_name, guest_email, guests,
         check_in, check_out, nights, nightly_rate, total, status)
       VALUES ($1, $2, 'Prueba RF-02', 'rf02@e2e.test', 1, $3, $4, 3,
         100000, 300000, $5)
       RETURNING id`,
      [`RF02-${numero}`, await idHabitacion(numero), LLEGADA, SALIDA, estado],
    );
    idsInsertados.push(rows[0].id);
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(JwtService)
      // En la prueba el "token" es directamente el rol.
      .useValue({
        verifyAsync: (token: string) =>
          Promise.resolve({ sub: 1, email: 'prueba@hotel', role: token }),
      })
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    db = app.get(DatabaseService);
  });

  afterAll(async () => {
    await db.query('DELETE FROM reservations WHERE id = ANY($1)', [
      idsInsertados,
    ]);
    await db.query(`UPDATE rooms SET status = 'DISPONIBLE'`);
    await app.close();
  });

  describe('GET /disponibilidad', () => {
    it('lista las 15 habitaciones libres con noches y subtotal', async () => {
      const res = await http()
        .get(`/disponibilidad?llegada=${LLEGADA}&salida=${SALIDA}`)
        .expect(200);
      const libres = res.body as { numero: string; noches: number }[];
      expect(libres).toHaveLength(15);
      expect(libres[0]).toMatchObject({ numero: '101', noches: 3 });
    });

    it('filtra por huéspedes', async () => {
      const res = await http()
        .get(`/disponibilidad?llegada=${LLEGADA}&salida=${SALIDA}&huespedes=3`)
        .expect(200);
      expect(
        (res.body as { tipo: string }[]).every((h) => h.tipo === 'Suite'),
      ).toBe(true);
    });

    it('sin fechas responde 400', async () => {
      await http().get('/disponibilidad').expect(400);
      await http().get(`/disponibilidad?llegada=${LLEGADA}`).expect(400);
    });
  });

  describe('GET /disponibilidad/calendario', () => {
    it('sin token responde 401 y un huésped recibe 403', async () => {
      await http().get('/disponibilidad/calendario').expect(401);
      await http()
        .get('/disponibilidad/calendario')
        .set('Authorization', 'Bearer HUESPED')
        .expect(403);
    });

    it('recepción ve la matriz del mes con las 15 habitaciones', async () => {
      const res = await http()
        .get('/disponibilidad/calendario?mes=2027-02')
        .set('Authorization', 'Bearer RECEPCIONISTA')
        .expect(200);
      const cal = res.body as {
        dias: string[];
        habitaciones: { dias: string[] }[];
      };
      expect(cal.dias).toHaveLength(28);
      expect(cal.habitaciones).toHaveLength(15);
    });

    it('mes inválido responde 400', async () => {
      await http()
        .get('/disponibilidad/calendario?mes=2027-13')
        .set('Authorization', 'Bearer ADMINISTRADOR')
        .expect(400);
    });
  });

  describe('con reservas de RF-03', () => {
    beforeAll(async () => {
      // Suites: 301 reservada, 302 en curso, 303 cancelada, y la 101 en mantenimiento
      await reservar('301', 'CONFIRMADA');
      await reservar('302', 'EN_CURSO');
      await reservar('303', 'CANCELADA');
      await db.query(
        `UPDATE rooms SET status = 'EN_MANTENIMIENTO' WHERE number = '101'`,
      );
    });

    it('las habitaciones con reserva activa o en mantenimiento no salen libres', async () => {
      const res = await http()
        .get(`/disponibilidad?llegada=${LLEGADA}&salida=${SALIDA}`)
        .expect(200);
      const numeros = (res.body as { numero: string }[]).map((h) => h.numero);
      expect(numeros).not.toContain('301');
      expect(numeros).not.toContain('302');
      expect(numeros).not.toContain('101');
      expect(numeros).toContain('303'); // la cancelada no bloquea
      expect(numeros).toHaveLength(12);
    });

    it('el día de salida la habitación ya está libre', async () => {
      const res = await http()
        .get(`/disponibilidad?llegada=${SALIDA}&salida=${enDias(204)}`)
        .expect(200);
      const numeros = (res.body as { numero: string }[]).map((h) => h.numero);
      expect(numeros).toContain('301');
    });

    it('el catálogo también descuenta las suites reservadas', async () => {
      const res = await http()
        .get(`/catalogo?llegada=${LLEGADA}&salida=${SALIDA}&tipoId=3`)
        .expect(200);
      expect(res.body).toEqual([
        expect.objectContaining({ nombre: 'Suite', habitacionesLibres: 1 }),
      ]);
    });

    it('el calendario pinta RESERVADA, OCUPADA y MANTENIMIENTO', async () => {
      const mes = LLEGADA.slice(0, 7);
      const res = await http()
        .get(`/disponibilidad/calendario?mes=${mes}`)
        .set('Authorization', 'Bearer RECEPCIONISTA')
        .expect(200);
      const cal = res.body as {
        dias: string[];
        habitaciones: { numero: string; dias: string[] }[];
        ocupacion: { fecha: string; ocupadas: number; total: number }[];
      };
      const i = cal.dias.indexOf(LLEGADA);
      const fila = (n: string) => cal.habitaciones.find((h) => h.numero === n)!;
      expect(fila('301').dias[i]).toBe('RESERVADA');
      expect(fila('302').dias[i]).toBe('OCUPADA');
      expect(fila('303').dias[i]).toBe('LIBRE');
      expect(fila('101').dias[i]).toBe('MANTENIMIENTO');
      expect(cal.ocupacion[i]).toMatchObject({ ocupadas: 2, total: 14 });
    });
  });
});
