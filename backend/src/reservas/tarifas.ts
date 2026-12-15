/**
 * RF-03: total = noches × tarifa, con recargo en temporada alta.
 *
 * Temporada alta del Hotel Bahía (vacaciones en Colombia):
 *  - 15 de diciembre al 15 de enero
 *  - 15 de junio al 15 de julio
 *  - Semana Santa (Domingo de Ramos a Domingo de Resurrección)
 * Cada noche que cae en temporada alta se cobra con el recargo.
 */
export const RECARGO_TEMPORADA_ALTA = 0.2; // 20 %

const MS_POR_DIA = 24 * 60 * 60 * 1000;

function aFecha(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

function aIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Domingo de Pascua (algoritmo de Meeus/Jones/Butcher, calendario gregoriano). */
export function domingoDePascua(anio: number): string {
  const a = anio % 19;
  const b = Math.floor(anio / 100);
  const c = anio % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return aIso(new Date(Date.UTC(anio, mes - 1, dia)));
}

export function esTemporadaAlta(iso: string): boolean {
  const mmdd = iso.slice(5);
  if (mmdd >= '12-15' || mmdd <= '01-15') return true;
  if (mmdd >= '06-15' && mmdd <= '07-15') return true;

  const pascua = aFecha(domingoDePascua(Number(iso.slice(0, 4))));
  const ramos = new Date(pascua.getTime() - 7 * MS_POR_DIA);
  const fecha = aFecha(iso);
  return fecha >= ramos && fecha <= pascua;
}

/** Fechas (AAAA-MM-DD) de cada noche: desde la llegada hasta el día antes de la salida. */
export function nochesEntre(llegada: string, salida: string): string[] {
  const fechas: string[] = [];
  for (
    let d = aFecha(llegada);
    d < aFecha(salida);
    d = new Date(d.getTime() + MS_POR_DIA)
  ) {
    fechas.push(aIso(d));
  }
  return fechas;
}

const redondear = (n: number) => Math.round(n * 100) / 100;

export interface Cotizacion {
  noches: number;
  nochesTemporadaAlta: number;
  tarifa: number;
  /** Precio de cada noche, en orden, ya con recargo si aplica. */
  precios: number[];
  total: number;
}

export function cotizar(
  llegada: string,
  salida: string,
  tarifa: number,
): Cotizacion {
  const fechas = nochesEntre(llegada, salida);
  const precios = fechas.map((f) =>
    redondear(
      esTemporadaAlta(f) ? tarifa * (1 + RECARGO_TEMPORADA_ALTA) : tarifa,
    ),
  );
  return {
    noches: fechas.length,
    nochesTemporadaAlta: fechas.filter(esTemporadaAlta).length,
    tarifa,
    precios,
    total: redondear(precios.reduce((s, p) => s + p, 0)),
  };
}
