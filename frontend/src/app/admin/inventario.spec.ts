import { registerLocaleData } from '@angular/common';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localeEsCo from '@angular/common/locales/es-CO';
import { LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { Admin } from './admin';
import { Inventario } from './inventario';
import { HabitacionInventario, InventarioService, TipoInventario } from './inventario.service';

registerLocaleData(localeEsCo);

const TIPO: TipoInventario = {
  id: 2,
  name: 'Doble',
  description: '',
  capacity: 2,
  nightly_rate: 200000,
  amenities: ['Wifi', 'TV'],
  images: [],
};

describe('Inventario (RF-04)', () => {
  let fixture: ComponentFixture<Inventario>;
  let el: HTMLElement;
  let s: jasmine.SpyObj<InventarioService>;

  const crear = async () => {
    s = jasmine.createSpyObj<InventarioService>('InventarioService', [
      'tipos',
      'crearTipo',
      'actualizarTipo',
      'borrarTipo',
      'habitaciones',
      'crearHabitacion',
      'cambiarEstado',
      'borrarHabitacion',
    ]);
    s.tipos.and.returnValue(of([{ ...TIPO }]));
    s.habitaciones.and.returnValue(
      of([
        {
          id: 7,
          number: '201',
          floor: 2,
          type_id: 2,
          type_name: 'Doble',
          status: 'DISPONIBLE' as const,
        },
      ]),
    );
    s.crearTipo.and.returnValue(of(TIPO));
    s.actualizarTipo.and.returnValue(of(TIPO));
    s.borrarTipo.and.returnValue(of(undefined));
    s.crearHabitacion.and.returnValue(of({} as HabitacionInventario));
    s.cambiarEstado.and.returnValue(of({} as HabitacionInventario));
    s.borrarHabitacion.and.returnValue(of(undefined));
    await TestBed.configureTestingModule({
      imports: [Inventario],
      providers: [
        { provide: InventarioService, useValue: s },
        { provide: LOCALE_ID, useValue: 'es-CO' },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(Inventario);
    el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const boton = (texto: string) =>
    Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent?.trim() === texto,
    )!;
  const escribir = (id: string, valor: string) => {
    const input = el.querySelector<HTMLInputElement | HTMLSelectElement>(`#${id}`)!;
    input.value = valor;
    input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? 'change' : 'input'));
  };

  it('lista tipos y habitaciones', async () => {
    await crear();
    expect(el.textContent).toContain('Doble');
    expect(el.textContent).toContain('Wifi, TV');
    expect(el.querySelectorAll('tbody')[1].textContent).toContain('201');
  });

  it('crea un tipo con sus amenidades', async () => {
    await crear();
    boton('Agregar tipo').click();
    expect(s.crearTipo).not.toHaveBeenCalled();
    escribir('tipo-nombre', 'Familiar');
    escribir('tipo-amenidades', 'Wifi, , Cocina ');
    el.querySelectorAll('form')[0].dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(s.crearTipo).toHaveBeenCalledWith(
      jasmine.objectContaining({ name: 'Familiar', amenities: ['Wifi', 'Cocina'] }),
    );
    expect(el.querySelector('[data-testid="aviso"]')?.textContent).toContain('Familiar');
  });

  it('actualiza la tarifa y borra un tipo tras confirmar', async () => {
    await crear();
    boton('Guardar').click();
    expect(s.actualizarTipo).toHaveBeenCalledWith(2, { capacity: 2, nightly_rate: 200000 });
    spyOn(window, 'confirm').and.returnValues(false, true);
    const borrar = el.querySelectorAll<HTMLButtonElement>('tbody')[0].querySelectorAll('button')[1];
    borrar.click();
    expect(s.borrarTipo).not.toHaveBeenCalled();
    borrar.click();
    expect(s.borrarTipo).toHaveBeenCalledWith(2);
  });

  it('crea una habitación, cambia su estado y la borra', async () => {
    await crear();
    escribir('habitacion-numero', '401');
    escribir('habitacion-piso', '4');
    const tipo = el.querySelector<HTMLSelectElement>('#habitacion-tipo')!;
    tipo.selectedIndex = 1;
    tipo.dispatchEvent(new Event('change'));
    el.querySelectorAll('form')[1].dispatchEvent(new Event('submit'));
    expect(s.crearHabitacion).toHaveBeenCalledWith({ number: '401', floor: 4, type_id: 2 });

    const estado = el.querySelector<HTMLSelectElement>('select[data-estado]')!;
    estado.value = 'EN_MANTENIMIENTO';
    estado.dispatchEvent(new Event('change'));
    expect(s.cambiarEstado).toHaveBeenCalledWith(7, 'EN_MANTENIMIENTO');

    spyOn(window, 'confirm').and.returnValue(true);
    el.querySelectorAll<HTMLButtonElement>('tbody')[1].querySelector('button')!.click();
    expect(s.borrarHabitacion).toHaveBeenCalledWith(7);
  });

  it('no crea una habitación sin datos y muestra los errores del backend', async () => {
    await crear();
    el.querySelectorAll('form')[1].dispatchEvent(new Event('submit'));
    expect(s.crearHabitacion).not.toHaveBeenCalled();

    s.borrarTipo.and.returnValue(
      throwError(
        () =>
          new HttpErrorResponse({ status: 409, error: { message: 'El tipo tiene habitaciones' } }),
      ),
    );
    spyOn(window, 'confirm').and.returnValue(true);
    el.querySelectorAll<HTMLButtonElement>('tbody')[0].querySelectorAll('button')[1].click();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="error"]')?.textContent).toContain('tiene habitaciones');

    s.actualizarTipo.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 400, error: { message: ['a', 'b'] } })),
    );
    boton('Guardar').click();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="error"]')?.textContent).toContain('a. b');

    s.cambiarEstado.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    fixture.componentInstance['cambiarEstado'](
      { id: 7, number: '201', floor: 2, type_id: 2, type_name: 'Doble', status: 'DISPONIBLE' },
      'OCUPADA',
    );
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="error"]')?.textContent).toContain(
      'No se pudo completar',
    );
  });

  it('avisa si no cargan los datos', async () => {
    await crear();
    s.tipos.and.returnValue(throwError(() => new Error('x')));
    s.habitaciones.and.returnValue(throwError(() => new Error('x')));
    fixture.componentInstance['cargar']();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="error"]')?.textContent).toContain('No pudimos cargar');
  });
});

describe('Admin', () => {
  it('muestra las pestañas de panel e inventario', () => {
    TestBed.configureTestingModule({ imports: [Admin], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(Admin);
    fixture.detectChanges();
    const enlaces = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('nav a'),
    ).map((a) => a.textContent?.trim());
    expect(enlaces).toEqual(['Panel', 'Inventario']);
  });
});

describe('InventarioService', () => {
  it('llama a /room-types y /rooms', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const s = TestBed.inject(InventarioService);
    const http = TestBed.inject(HttpTestingController);
    s.tipos().subscribe();
    s.crearTipo({
      name: 'x',
      description: '',
      capacity: 1,
      nightly_rate: 1,
      amenities: [],
    }).subscribe();
    s.actualizarTipo(1, { capacity: 3 }).subscribe();
    s.borrarTipo(1).subscribe();
    s.habitaciones().subscribe();
    s.crearHabitacion({ number: '1', floor: 1, type_id: 1 }).subscribe();
    s.cambiarEstado(1, 'OCUPADA').subscribe();
    s.borrarHabitacion(1).subscribe();
    expect(
      http
        .match(() => true)
        .map((r) => `${r.request.method} ${r.request.url.replace(/^https?:\/\/[^/]+/, '')}`),
    ).toEqual([
      'GET /room-types',
      'POST /room-types',
      'PATCH /room-types/1',
      'DELETE /room-types/1',
      'GET /rooms',
      'POST /rooms',
      'PATCH /rooms/1/status',
      'DELETE /rooms/1',
    ]);
  });
});
