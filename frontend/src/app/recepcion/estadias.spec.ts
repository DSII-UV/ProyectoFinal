import { registerLocaleData } from '@angular/common';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localeEsCo from '@angular/common/locales/es-CO';
import { LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { Estadias } from './estadias';
import { Cuenta, Estadia, RecepcionService } from './recepcion.service';

registerLocaleData(localeEsCo);

const base: Estadia = {
  id: 1,
  codigo: 'HB-AAA222',
  habitacion: { id: 7, numero: '201', tipo: 'Doble' },
  huesped: { nombre: 'Ana', email: 'ana@x.com' },
  huespedes: 2,
  llegada: '2030-01-01',
  salida: '2030-01-03',
  noches: 2,
  total: 400000,
  cargoCancelacion: 0,
  estado: 'PENDIENTE',
};
const CUENTA: Cuenta = {
  reserva: { ...base, estado: 'FINALIZADA' },
  hospedaje: 400000,
  consumos: [{ producto: 'Agua', cantidad: 2, precioUnitario: 3500, total: 7000 }],
  totalConsumos: 7000,
  cargoCancelacion: 0,
  total: 407000,
};

describe('Estadias (RF-06)', () => {
  let fixture: ComponentFixture<Estadias>;
  let el: HTMLElement;
  let s: jasmine.SpyObj<RecepcionService>;

  const crear = async (lista: Estadia[]) => {
    s = jasmine.createSpyObj<RecepcionService>('RecepcionService', [
      'estadias',
      'habitaciones',
      'confirmar',
      'checkIn',
      'checkOut',
      'cambiarHabitacion',
      'cuentaPdf',
    ]);
    s.estadias.and.returnValue(of(lista));
    s.habitaciones.and.returnValue(
      of([
        { id: 7, number: '201', type_name: 'Doble', status: 'DISPONIBLE' },
        { id: 8, number: '202', type_name: 'Doble', status: 'DISPONIBLE' },
        { id: 9, number: '203', type_name: 'Doble', status: 'EN_MANTENIMIENTO' },
      ]),
    );
    s.confirmar.and.returnValue(of(base));
    s.checkIn.and.returnValue(of(base));
    s.checkOut.and.returnValue(of(CUENTA));
    s.cambiarHabitacion.and.returnValue(of(base));
    s.cuentaPdf.and.returnValue(of(new Blob(['%PDF-'])));
    await TestBed.configureTestingModule({
      imports: [Estadias],
      providers: [
        { provide: RecepcionService, useValue: s },
        { provide: LOCALE_ID, useValue: 'es-CO' },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(Estadias);
    el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  };
  const boton = (texto: string) =>
    Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent?.trim() === texto,
    )!;

  it('por defecto muestra solo las reservas activas', async () => {
    await crear([base, { ...base, id: 2, codigo: 'HB-FIN', estado: 'FINALIZADA' }]);
    expect(el.querySelector('tbody')?.textContent).toContain('HB-AAA222');
    expect(el.querySelector('tbody')?.textContent).not.toContain('HB-FIN');
  });

  it('confirma y hace el check-in de una reserva pendiente', async () => {
    await crear([base]);
    boton('Confirmar').click();
    expect(s.confirmar).toHaveBeenCalledWith('HB-AAA222');
    boton('Check-in').click();
    fixture.detectChanges();
    expect(s.checkIn).toHaveBeenCalledWith('HB-AAA222');
    expect(el.querySelector('[data-testid="aviso"]')?.textContent).toContain('habitación 201');
  });

  it('el check-out muestra la cuenta y permite descargar el PDF', async () => {
    await crear([{ ...base, estado: 'EN_CURSO' }]);
    spyOn(URL, 'createObjectURL').and.returnValue('blob:x');
    spyOn(URL, 'revokeObjectURL');
    spyOn(HTMLAnchorElement.prototype, 'click');
    boton('Check-out').click();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="cuenta"]')?.textContent).toContain('Agua');
    boton('Descargar PDF').click();
    expect(s.cuentaPdf).toHaveBeenCalledWith('HB-AAA222');
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalled();
  });

  it('cambia de habitación a una que no esté en mantenimiento', async () => {
    await crear([{ ...base, estado: 'CONFIRMADA' }]);
    boton('Cambiar habitación').click();
    fixture.detectChanges();
    const opciones = Array.from(el.querySelectorAll('.cambio option')).map((o) =>
      o.textContent?.trim(),
    );
    expect(opciones).toEqual(['Nueva habitación', '202 · Doble']);
    const select = el.querySelector<HTMLSelectElement>('.cambio select')!;
    select.selectedIndex = 1;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    boton('Mover').click();
    expect(s.cambiarHabitacion).toHaveBeenCalledWith('HB-AAA222', 8);
  });

  it('muestra el error del backend', async () => {
    await crear([base]);
    s.checkIn.and.returnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { message: 'El check-in es a partir del 2030-01-01' },
          }),
      ),
    );
    boton('Check-in').click();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="error"]')?.textContent).toContain('a partir del');

    s.checkOut.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    fixture.componentInstance['checkOut'](base);
    s.cuentaPdf.and.returnValue(throwError(() => new Error('x')));
    fixture.componentInstance['descargar']('HB-AAA222');
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="error"]')?.textContent).toContain(
      'No pudimos generar el PDF',
    );
  });

  it('filtra por estado y avisa si la lista no carga', async () => {
    await crear([base]);
    s.estadias.and.returnValue(throwError(() => new Error('caída')));
    fixture.componentInstance['filtro'] = 'CANCELADA';
    fixture.componentInstance['cargar']();
    fixture.detectChanges();
    expect(s.estadias).toHaveBeenCalledWith('CANCELADA');
    expect(el.textContent).toContain('No pudimos cargar las reservas');
  });
});

describe('RecepcionService', () => {
  it('llama a los endpoints de recepción', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const s = TestBed.inject(RecepcionService);
    const http = TestBed.inject(HttpTestingController);
    s.estadias().subscribe();
    s.estadias('EN_CURSO').subscribe();
    s.habitaciones().subscribe();
    s.confirmar('A').subscribe();
    s.checkIn('A').subscribe();
    s.checkOut('A').subscribe();
    s.cambiarHabitacion('A', 3).subscribe();
    s.cuentaPdf('A').subscribe();
    expect(
      http
        .match(() => true)
        .map(
          (r) => `${r.request.method} ${r.request.urlWithParams.replace(/^https?:\/\/[^/]+/, '')}`,
        ),
    ).toEqual([
      'GET /reservas',
      'GET /reservas?estado=EN_CURSO',
      'GET /rooms',
      'PATCH /reservas/A/estado',
      'POST /recepcion/A/check-in',
      'POST /recepcion/A/check-out',
      'PATCH /recepcion/A/habitacion',
      'GET /recepcion/A/cuenta.pdf',
    ]);
  });
});
