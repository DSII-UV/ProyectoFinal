import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  cargoCancelacion,
  generarCodigo,
  hoyColombia,
  validarEstado,
  validarSolicitud,
  validarTransicion,
} from './reservas.reglas';

const HOY = '2026-12-15';
const base = {
  tipoId: 1,
  llegada: '2026-12-20',
  salida: '2026-12-22',
  huespedes: 2,
};

describe('Reglas de reservas (RF-03)', () => {
  describe('validarSolicitud', () => {
    it('acepta una solicitud por tipo', () => {
      expect(validarSolicitud(base, HOY)).toEqual({
        ...base,
        habitacionId: undefined,
        nombreHuesped: undefined,
        emailHuesped: undefined,
      });
    });

    it('acepta una solicitud por habitación con datos del huésped', () => {
      const s = validarSolicitud(
        {
          habitacionId: 7,
          llegada: HOY,
          salida: '2026-12-16',
          huespedes: 1,
          nombreHuesped: '  Ana Pérez ',
          emailHuesped: 'ana@correo.com',
        },
        HOY,
      );
      expect(s.habitacionId).toBe(7);
      expect(s.nombreHuesped).toBe('Ana Pérez');
    });

    it.each([
      ['cuerpo vacío', null],
      ['cuerpo que es una lista', []],
      ['sin habitación ni tipo', { ...base, tipoId: undefined }],
      ['con habitación y tipo a la vez', { ...base, habitacionId: 3 }],
      ['tipoId no entero', { ...base, tipoId: 1.5 }],
      ['fecha con formato inválido', { ...base, llegada: '20/12/2026' }],
      ['fecha inexistente', { ...base, salida: '2026-02-31' }],
      ['llegada en el pasado', { ...base, llegada: '2026-12-14' }],
      ['salida igual a la llegada', { ...base, salida: '2026-12-20' }],
      ['salida antes de la llegada', { ...base, salida: '2026-12-19' }],
      ['más de 30 noches', { ...base, salida: '2027-01-20' }],
      ['huéspedes en cero', { ...base, huespedes: 0 }],
      ['huéspedes como texto', { ...base, huespedes: '2' }],
      ['nombre vacío', { ...base, nombreHuesped: '  ' }],
      ['correo inválido', { ...base, emailHuesped: 'ana-sin-arroba' }],
    ])('rechaza %s con 400', (_caso, body) => {
      expect(() => validarSolicitud(body, HOY)).toThrow(BadRequestException);
    });

    it('permite exactamente 30 noches', () => {
      expect(() =>
        validarSolicitud({ ...base, salida: '2027-01-19' }, HOY),
      ).not.toThrow();
    });
  });

  describe('estados', () => {
    it('valida los cinco estados', () => {
      expect(validarEstado('EN_CURSO')).toBe('EN_CURSO');
      expect(() => validarEstado('ROTA')).toThrow(BadRequestException);
      expect(() => validarEstado(3)).toThrow(BadRequestException);
    });

    it.each([
      ['PENDIENTE', 'CONFIRMADA'],
      ['PENDIENTE', 'CANCELADA'],
      ['CONFIRMADA', 'EN_CURSO'],
      ['CONFIRMADA', 'CANCELADA'],
      ['EN_CURSO', 'FINALIZADA'],
    ] as const)('permite %s → %s', (actual, nuevo) => {
      expect(() => validarTransicion(actual, nuevo)).not.toThrow();
    });

    it.each([
      ['PENDIENTE', 'EN_CURSO'],
      ['CONFIRMADA', 'FINALIZADA'],
      ['EN_CURSO', 'CANCELADA'],
      ['FINALIZADA', 'CANCELADA'],
      ['CANCELADA', 'CONFIRMADA'],
    ] as const)('rechaza %s → %s con 409', (actual, nuevo) => {
      expect(() => validarTransicion(actual, nuevo)).toThrow(ConflictException);
    });
  });

  describe('cargoCancelacion (sin cargo hasta 48 h antes)', () => {
    // Check-in: 20 de diciembre a las 15:00 hora Colombia = 20:00 UTC.
    // Límite sin cargo: 18 de diciembre a las 20:00 UTC.
    it('sin cargo con más de 48 h de anticipación', () => {
      expect(
        cargoCancelacion(
          '2026-12-20',
          240000,
          new Date('2026-12-18T19:59:59Z'),
        ),
      ).toBe(0);
    });

    it('sin cargo justo en el límite de 48 h', () => {
      expect(
        cargoCancelacion(
          '2026-12-20',
          240000,
          new Date('2026-12-18T20:00:00Z'),
        ),
      ).toBe(0);
    });

    it('cobra la primera noche dentro de las 48 h', () => {
      expect(
        cargoCancelacion(
          '2026-12-20',
          240000,
          new Date('2026-12-18T20:00:01Z'),
        ),
      ).toBe(240000);
    });
  });

  it('hoyColombia usa UTC-5', () => {
    expect(hoyColombia(new Date('2026-12-16T03:00:00Z'))).toBe('2026-12-15');
    expect(hoyColombia(new Date('2026-12-16T06:00:00Z'))).toBe('2026-12-16');
  });

  it('generarCodigo produce HB- y 6 caracteres sin ambiguos', () => {
    expect(generarCodigo(() => 0)).toBe('HB-222222');
    const codigo = generarCodigo();
    expect(codigo).toMatch(/^HB-[2-9A-HJKMNP-Z]{6}$/);
  });
});
