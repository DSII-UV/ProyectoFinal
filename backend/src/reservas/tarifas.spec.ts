import {
  cotizar,
  domingoDePascua,
  esTemporadaAlta,
  nochesEntre,
  RECARGO_TEMPORADA_ALTA,
} from './tarifas';

describe('Tarifas (RF-03)', () => {
  describe('domingoDePascua', () => {
    it.each([
      [2024, '2024-03-31'],
      [2025, '2025-04-20'],
      [2026, '2026-04-05'],
      [2027, '2027-03-28'],
    ])('%i → %s', (anio, esperado) => {
      expect(domingoDePascua(anio)).toBe(esperado);
    });
  });

  describe('esTemporadaAlta', () => {
    it.each([
      ['2026-12-15', true], // inicio de vacaciones de fin de año
      ['2026-12-31', true],
      ['2027-01-15', true], // fin de vacaciones de fin de año
      ['2027-01-16', false],
      ['2026-12-14', false],
      ['2027-06-14', false],
      ['2027-06-15', true], // vacaciones de mitad de año
      ['2027-07-15', true],
      ['2027-07-16', false],
      ['2026-03-29', true], // Domingo de Ramos 2026
      ['2026-04-05', true], // Domingo de Pascua 2026
      ['2026-03-28', false],
      ['2026-04-06', false],
      ['2026-10-10', false],
    ])('%s → %s', (fecha, esperado) => {
      expect(esTemporadaAlta(fecha)).toBe(esperado);
    });
  });

  it('nochesEntre cuenta desde la llegada hasta el día antes de la salida', () => {
    expect(nochesEntre('2026-02-27', '2026-03-02')).toEqual([
      '2026-02-27',
      '2026-02-28',
      '2026-03-01',
    ]);
    expect(nochesEntre('2026-05-01', '2026-05-01')).toEqual([]);
  });

  it('sin temporada alta: total = noches × tarifa', () => {
    expect(cotizar('2026-10-10', '2026-10-13', 200000)).toEqual({
      noches: 3,
      nochesTemporadaAlta: 0,
      tarifa: 200000,
      precios: [200000, 200000, 200000],
      total: 600000,
    });
  });

  it('aplica el recargo solo a las noches de temporada alta', () => {
    // 13 y 14 de diciembre son temporada baja; 15 y 16 son temporada alta.
    const c = cotizar('2026-12-13', '2026-12-17', 100000);
    const alta = 100000 * (1 + RECARGO_TEMPORADA_ALTA);
    expect(c.nochesTemporadaAlta).toBe(2);
    expect(c.precios).toEqual([100000, 100000, alta, alta]);
    expect(c.total).toBe(200000 + 2 * alta);
  });

  it('redondea a centavos', () => {
    expect(cotizar('2026-12-20', '2026-12-21', 99999.99).total).toBe(119999.99);
  });
});
