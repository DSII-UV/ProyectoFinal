import { BadRequestException } from '@nestjs/common';
import { hoyColombia, noches, parseFiltros } from './catalogo.filtros';

describe('parseFiltros (RF-01)', () => {
  const HOY = '2026-12-14';
  const parse = (q: Record<string, unknown>) => parseFiltros(q, HOY);

  it('sin parámetros no aplica filtros', () => {
    expect(parse({})).toEqual({
      huespedes: undefined,
      tipoId: undefined,
      precioMin: undefined,
      precioMax: undefined,
      llegada: undefined,
      salida: undefined,
    });
  });

  it('convierte los query params a números y fechas', () => {
    expect(
      parse({
        huespedes: '2',
        tipoId: '3',
        precioMin: '100000',
        precioMax: '250000.5',
        llegada: '2026-12-20',
        salida: '2026-12-23',
      }),
    ).toEqual({
      huespedes: 2,
      tipoId: 3,
      precioMin: 100000,
      precioMax: 250000.5,
      llegada: '2026-12-20',
      salida: '2026-12-23',
    });
  });

  it('acepta números además de texto', () => {
    expect(parse({ huespedes: 3 }).huespedes).toBe(3);
  });

  it('ignora cadenas vacías y toma el primer valor si viene repetido', () => {
    expect(parse({ huespedes: '', tipoId: ['2', '5'] })).toMatchObject({
      huespedes: undefined,
      tipoId: 2,
    });
  });

  it.each([
    [{ huespedes: '0' }],
    [{ huespedes: '1.5' }],
    [{ huespedes: 'dos' }],
    [{ tipoId: '-1' }],
    [{ precioMin: '-5' }],
    [{ precioMax: 'barato' }],
    [{ huespedes: { $gt: 1 } }], // ?huespedes[$gt]=1 llega como objeto
  ])('rechaza valores inválidos %j', (q) => {
    expect(() => parse(q)).toThrow(BadRequestException);
  });

  it('rechaza precioMin mayor que precioMax', () => {
    expect(() => parse({ precioMin: '300', precioMax: '100' })).toThrow(
      'precioMin no puede ser mayor que precioMax',
    );
  });

  it.each(['2026/12/20', '20-12-2026', '2026-02-31', '2026-13-01'])(
    'rechaza la fecha mal formada %s',
    (llegada) => {
      expect(() => parse({ llegada, salida: '2027-01-01' })).toThrow(
        'llegada debe tener formato AAAA-MM-DD',
      );
    },
  );

  it('exige llegada y salida juntas', () => {
    expect(() => parse({ llegada: '2026-12-20' })).toThrow(
      'Indica llegada y salida juntas',
    );
    expect(() => parse({ salida: '2026-12-20' })).toThrow(
      'Indica llegada y salida juntas',
    );
  });

  it('rechaza llegada en el pasado', () => {
    expect(() =>
      parse({ llegada: '2026-12-13', salida: '2026-12-15' }),
    ).toThrow('La llegada no puede ser en el pasado');
  });

  it('acepta llegar hoy', () => {
    expect(parse({ llegada: HOY, salida: '2026-12-15' }).llegada).toBe(HOY);
  });

  it('rechaza salida igual o anterior a la llegada', () => {
    expect(() =>
      parse({ llegada: '2026-12-20', salida: '2026-12-20' }),
    ).toThrow('La salida debe ser después de la llegada');
    expect(() =>
      parse({ llegada: '2026-12-20', salida: '2026-12-18' }),
    ).toThrow('La salida debe ser después de la llegada');
  });

  it('usa la fecha actual cuando no se indica hoy', () => {
    expect(() =>
      parseFiltros({ llegada: '2000-01-01', salida: '2000-01-02' }),
    ).toThrow('La llegada no puede ser en el pasado');
  });
});

describe('noches', () => {
  it('cuenta las noches entre dos fechas, incluso cambiando de mes y año', () => {
    expect(noches('2026-12-20', '2026-12-23')).toBe(3);
    expect(noches('2026-12-30', '2027-01-02')).toBe(3);
    expect(noches('2028-02-28', '2028-03-01')).toBe(2); // año bisiesto
  });
});

describe('hoyColombia', () => {
  it('a las 8 p. m. de Colombia sigue siendo el mismo día (aunque en UTC ya es mañana)', () => {
    // 2026-12-15T01:00Z = 14 de diciembre, 8:00 p. m. en Colombia
    expect(hoyColombia(new Date('2026-12-15T01:00:00Z'))).toBe('2026-12-14');
  });

  it('a medianoche de Colombia ya cambia de día', () => {
    expect(hoyColombia(new Date('2026-12-15T05:00:00Z'))).toBe('2026-12-15');
  });

  it('sin argumento usa la hora actual', () => {
    expect(hoyColombia()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
