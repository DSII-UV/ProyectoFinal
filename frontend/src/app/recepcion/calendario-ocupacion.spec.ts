import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { hoyLocal } from '../catalogo/catalogo';
import { CalendarioOcupacion, inicialDia, nombreMes } from './calendario-ocupacion';
import { Calendario, DisponibilidadService, EstadoDia, moverMes } from './disponibilidad.service';

/** Calendario falso de 3 días con 2 habitaciones. */
function calendarioFalso(mes: string, dias: string[]): Calendario {
  const fila = (id: number, numero: string, estados: EstadoDia[]) => ({
    id,
    numero,
    piso: 1,
    tipo: 'Doble',
    estado: 'DISPONIBLE',
    dias: estados,
  });
  return {
    mes,
    dias,
    habitaciones: [
      fila(1, '201', ['LIBRE', 'RESERVADA', 'OCUPADA']),
      fila(2, '202', ['MANTENIMIENTO', 'LIBRE', 'RESERVADA']),
    ],
    ocupacion: dias.map((fecha, i) => ({
      fecha,
      ocupadas: i,
      total: 2,
      porcentaje: i * 50,
    })),
  };
}

describe('CalendarioOcupacion (RF-02)', () => {
  const HOY = hoyLocal();
  const MES = HOY.slice(0, 7);
  let fixture: ComponentFixture<CalendarioOcupacion>;
  let el: HTMLElement;
  let calendario: jasmine.Spy<(mes: string) => Observable<Calendario>>;

  const crear = async (respuesta?: Observable<Calendario>) => {
    calendario = jasmine.createSpy('calendario').and.callFake(
      (mes: string) =>
        respuesta ??
        of(
          calendarioFalso(
            mes,
            // HOY solo aparece si el mes pedido es el actual
            mes === MES ? [`${mes}-01`, HOY, `${mes}-28`] : [`${mes}-01`, `${mes}-02`, `${mes}-03`],
          ),
        ),
    );
    await TestBed.configureTestingModule({
      imports: [CalendarioOcupacion],
      providers: [{ provide: DisponibilidadService, useValue: { calendario } }],
    }).compileComponents();
    fixture = TestBed.createComponent(CalendarioOcupacion);
    el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  };

  const boton = (texto: string) =>
    Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent?.trim() === texto || b.getAttribute('aria-label') === texto,
    )!;

  it('al abrir carga el mes actual y muestra una fila por habitación', async () => {
    await crear();
    expect(calendario).toHaveBeenCalledWith(MES);
    expect(el.querySelector('[data-testid="mes"]')?.textContent).toBe(nombreMes(MES));
    expect(el.querySelectorAll('[data-testid="fila"]').length).toBe(2);
  });

  it('pinta cada celda con su estado y una descripción accesible', async () => {
    await crear();
    const celdas = el.querySelectorAll('[data-testid="fila"]')[0].querySelectorAll('td .celda');
    expect(
      Array.from(celdas).map((c) => Array.from(c.classList).find((x) => x !== 'celda')),
    ).toEqual(['LIBRE', 'RESERVADA', 'OCUPADA']);
    expect(celdas[1].getAttribute('aria-label')).toContain('Habitación 201');
    expect(celdas[1].getAttribute('aria-label')).toContain('Reservada');
  });

  it('muestra el porcentaje por día y el resumen de hoy', async () => {
    await crear();
    const porcentajes = Array.from(el.querySelectorAll('.porcentaje')).map((td) =>
      td.textContent?.trim(),
    );
    expect(porcentajes).toEqual(['0', '50', '100']);
    expect(el.querySelector('[data-testid="resumen-hoy"]')?.textContent).toContain('50 %');
    expect(el.querySelectorAll('th.hoy').length).toBe(1);
  });

  it('cambia de mes con las flechas y vuelve con Hoy', async () => {
    await crear();
    boton('Mes siguiente').click();
    fixture.detectChanges();
    expect(calendario).toHaveBeenCalledWith(moverMes(MES, 1));
    expect(el.querySelector('[data-testid="mes"]')?.textContent).toBe(nombreMes(moverMes(MES, 1)));
    // En otro mes no hay resumen de hoy
    expect(el.querySelector('[data-testid="resumen-hoy"]')).toBeNull();

    boton('Mes anterior').click();
    boton('Mes anterior').click();
    fixture.detectChanges();
    expect(calendario).toHaveBeenCalledWith(moverMes(MES, -1));

    boton('Hoy').click();
    fixture.detectChanges();
    expect(calendario.calls.mostRecent().args[0]).toBe(MES);
  });

  it('con 403 explica quién puede verlo', async () => {
    await crear(throwError(() => new HttpErrorResponse({ status: 403 })));
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      'Solo recepción y administración',
    );
    expect(el.querySelector('table')).toBeNull();
  });

  it('con otro error muestra un mensaje genérico', async () => {
    await crear(throwError(() => new HttpErrorResponse({ status: 0 })));
    expect(el.textContent).toContain('No pudimos cargar el calendario');
  });

  it('nombreMes e inicialDia', () => {
    expect(nombreMes('2026-12')).toBe('diciembre de 2026');
    expect(nombreMes('2027-01')).toBe('enero de 2027');
    expect(inicialDia('2026-12-14')).toBe('L'); // lunes
    expect(inicialDia('2026-12-20')).toBe('D'); // domingo
  });
});
