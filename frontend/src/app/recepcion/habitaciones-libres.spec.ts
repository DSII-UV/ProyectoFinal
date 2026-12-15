import { registerLocaleData } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import localeEsCo from '@angular/common/locales/es-CO';
import { LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { hoyLocal } from '../catalogo/catalogo';
import { CatalogoService, FiltrosCatalogo } from '../catalogo/catalogo.service';
import { DisponibilidadService, HabitacionLibre } from './disponibilidad.service';
import { HabitacionesLibres, sumarDias } from './habitaciones-libres';

registerLocaleData(localeEsCo);

const LIBRE: HabitacionLibre = {
  id: 7,
  numero: '201',
  piso: 2,
  tipoId: 2,
  tipo: 'Doble',
  capacidad: 2,
  tarifa: 200000,
  noches: 1,
  subtotal: 200000,
};

describe('HabitacionesLibres (RF-02)', () => {
  const HOY = hoyLocal();
  let fixture: ComponentFixture<HabitacionesLibres>;
  let el: HTMLElement;
  let libres: jasmine.Spy<(f: FiltrosCatalogo) => Observable<HabitacionLibre[]>>;

  const crear = async (
    respuesta: Observable<HabitacionLibre[]> = of([LIBRE]),
    tipos: Observable<unknown[]> = of([{ id: 2, nombre: 'Doble' }]),
  ) => {
    libres = jasmine.createSpy('libres').and.returnValue(respuesta);
    await TestBed.configureTestingModule({
      imports: [HabitacionesLibres],
      providers: [
        { provide: DisponibilidadService, useValue: { libres } },
        { provide: CatalogoService, useValue: { listar: () => tipos } },
        { provide: LOCALE_ID, useValue: 'es-CO' },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(HabitacionesLibres);
    el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  };

  const escribir = (id: string, valor: string) => {
    const input = el.querySelector<HTMLInputElement>(`#${id}`)!;
    input.value = valor;
    input.dispatchEvent(new Event('input'));
  };
  const enviar = () => {
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  };

  it('al abrir consulta esta noche (hoy → mañana) y muestra la tabla', async () => {
    await crear();
    expect(libres).toHaveBeenCalledWith({
      llegada: HOY,
      salida: sumarDias(HOY, 1),
      tipoId: null,
      huespedes: null,
    });
    const fila = el.querySelector('[data-testid="libre"]')!;
    expect(fila.textContent).toContain('201');
    expect(fila.textContent).toContain('Doble');
    expect(fila.textContent).toContain('200.000');
    expect(el.querySelector('[data-testid="total-libres"]')?.textContent).toContain(
      '1 habitación libre',
    );
  });

  it('llena el selector de tipos y filtra por tipo y huéspedes', async () => {
    await crear();
    const select = el.querySelector<HTMLSelectElement>('#libres-tipo')!;
    expect(Array.from(select.options).map((o) => o.textContent)).toEqual(['Todos', 'Doble']);

    select.selectedIndex = 1;
    select.dispatchEvent(new Event('change'));
    escribir('libres-huespedes', '2');
    escribir('libres-llegada', sumarDias(HOY, 3));
    escribir('libres-salida', sumarDias(HOY, 5));
    libres.and.returnValue(of([LIBRE, { ...LIBRE, id: 8, numero: '202' }]));
    enviar();

    expect(libres).toHaveBeenCalledWith({
      llegada: sumarDias(HOY, 3),
      salida: sumarDias(HOY, 5),
      tipoId: 2,
      huespedes: 2,
    });
    expect(el.querySelectorAll('[data-testid="libre"]').length).toBe(2);
    expect(el.textContent).toContain('2 habitaciones libres');
  });

  it('no consulta si la salida es antes de la llegada', async () => {
    await crear();
    libres.calls.reset();
    escribir('libres-llegada', sumarDias(HOY, 5));
    escribir('libres-salida', sumarDias(HOY, 2));
    enviar();
    expect(libres).not.toHaveBeenCalled();
    expect(el.textContent).toContain('La salida debe ser después de la llegada');
  });

  it('avisa cuando no hay habitaciones libres', async () => {
    await crear(of([]));
    expect(el.textContent).toContain('No hay habitaciones libres en esas fechas');
    expect(el.querySelector('table')).toBeNull();
  });

  it('muestra el mensaje de la API si responde 400', async () => {
    await crear(
      throwError(
        () => new HttpErrorResponse({ status: 400, error: { message: 'Indica llegada y salida' } }),
      ),
    );
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Indica llegada y salida');
  });

  it('con otro error muestra un mensaje genérico', async () => {
    await crear(throwError(() => new HttpErrorResponse({ status: 500 })));
    expect(el.textContent).toContain('No pudimos consultar la disponibilidad');
  });

  it('si no carga los tipos, igual deja buscar con "Todos"', async () => {
    await crear(
      of([LIBRE]),
      throwError(() => new Error('caída')),
    );
    const opciones = el.querySelectorAll('#libres-tipo option');
    expect(opciones.length).toBe(1);
    expect(el.querySelectorAll('[data-testid="libre"]').length).toBe(1);
  });

  it('sumarDias cruza meses', () => {
    expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01');
  });
});
