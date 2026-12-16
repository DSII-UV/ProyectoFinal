import { registerLocaleData } from '@angular/common';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localeEsCo from '@angular/common/locales/es-CO';
import { LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { Dotacion } from './dotacion';
import { DotacionService, Existencia } from './dotacion.service';
import { Estadia, RecepcionService } from './recepcion.service';

registerLocaleData(localeEsCo);

const EXISTENCIAS: Existencia[] = [
  { item_id: 1, name: 'Toalla', category: 'TOALLAS', quantity: 4, min_quantity: 2 },
  { item_id: 3, name: 'Agua', category: 'MINIBAR', quantity: 2, min_quantity: 2 },
];
const ALOJADO = {
  id: 9,
  codigo: 'HB-ALOJ22',
  habitacion: { id: 7, numero: '201', tipo: 'Doble' },
  huesped: { nombre: 'Ana', email: 'a@x' },
  estado: 'EN_CURSO',
} as Estadia;

describe('Dotacion (RF-05)', () => {
  let fixture: ComponentFixture<Dotacion>;
  let el: HTMLElement;
  let d: jasmine.SpyObj<DotacionService>;
  let r: jasmine.SpyObj<RecepcionService>;

  const crear = async (opciones: { admin?: boolean; alojado?: boolean } = {}) => {
    d = jasmine.createSpyObj<DotacionService>('DotacionService', [
      'existencias',
      'reponer',
      'bajas',
      'consumir',
      'consumos',
    ]);
    d.existencias.and.returnValue(of(EXISTENCIAS));
    d.bajas.and.returnValue(
      of([{ room_number: '201', item_name: 'Agua', quantity: 2, min_quantity: 2 }]),
    );
    d.consumir.and.returnValue(of({}));
    d.reponer.and.returnValue(of({}));
    d.consumos.and.returnValue(
      of({
        items: [
          {
            id: 1,
            room_number: '201',
            item_name: 'Agua',
            reservation_id: null,
            quantity: 1,
            total: 3500,
            created_at: '2026-12-16T10:00:00Z',
          },
        ],
        total: 3500,
      }),
    );
    r = jasmine.createSpyObj<RecepcionService>('RecepcionService', ['habitaciones', 'estadias']);
    r.habitaciones.and.returnValue(
      of([{ id: 7, number: '201', type_name: 'Doble', status: 'OCUPADA' }]),
    );
    r.estadias.and.returnValue(of(opciones.alojado ? [ALOJADO] : []));
    await TestBed.configureTestingModule({
      imports: [Dotacion],
      providers: [
        { provide: DotacionService, useValue: d },
        { provide: RecepcionService, useValue: r },
        { provide: AuthService, useValue: { tieneRol: () => !!opciones.admin } },
        { provide: LOCALE_ID, useValue: 'es-CO' },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(Dotacion);
    el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  };
  const elegir = async () => {
    const select = el.querySelector<HTMLSelectElement>('#dotacion-habitacion')!;
    select.selectedIndex = 1;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const boton = (texto: string) =>
    Array.from(el.querySelectorAll<HTMLButtonElement>('button')).filter(
      (b) => b.textContent?.trim() === texto,
    );

  it('muestra la alerta de existencias bajas y las existencias de la habitación', async () => {
    await crear();
    expect(el.querySelector('[data-testid="alertas"]')?.textContent).toContain(
      'Habitación 201: Agua',
    );
    await elegir();
    expect(d.existencias).toHaveBeenCalledWith(7);
    expect(el.querySelectorAll('tbody tr').length).toBe(2);
    expect(el.querySelector('tr.baja')?.textContent).toContain('Agua');
    expect(el.textContent).toMatch(/Total:\s\$\s3\.500/);
    // Solo el minibar se consume y solo el administrador fija existencias.
    expect(boton('Registrar consumo').length).toBe(1);
    expect(boton('Fijar existencias').length).toBe(0);
  });

  it('carga el consumo a la reserva del huésped alojado', async () => {
    await crear({ alojado: true });
    await elegir();
    expect(el.querySelector('[data-testid="huesped"]')?.textContent).toContain('HB-ALOJ22');
    fixture.componentInstance['cantidades'][3] = 2;
    boton('Registrar consumo')[0].click();
    fixture.detectChanges();
    expect(d.consumir).toHaveBeenCalledWith(7, 3, 2, 9);
    expect(el.querySelector('[data-testid="aviso"]')?.textContent).toContain(
      'cargado a la reserva HB-ALOJ22',
    );
  });

  it('sin huésped alojado registra el consumo sin reserva', async () => {
    await crear();
    await elegir();
    expect(el.querySelector('[data-testid="huesped"]')?.textContent).toContain(
      'No hay un huésped alojado',
    );
    boton('Registrar consumo')[0].click();
    fixture.detectChanges();
    expect(d.consumir).toHaveBeenCalledWith(7, 3, 1, null);
    expect(el.querySelector('[data-testid="aviso"]')?.textContent).toContain('sin huésped');
  });

  it('el administrador fija existencias y se valida la cantidad', async () => {
    await crear({ admin: true });
    await elegir();
    boton('Fijar existencias')[0].click();
    fixture.detectChanges();
    expect(d.reponer).not.toHaveBeenCalled();
    expect(el.querySelector('[data-testid="error"]')?.textContent).toContain('Escribe la cantidad');
    fixture.componentInstance['cantidades'][1] = 6;
    boton('Fijar existencias')[0].click();
    expect(d.reponer).toHaveBeenCalledWith(7, 1, 6);
  });

  it('muestra el error del backend si no hay existencias', async () => {
    await crear();
    await elegir();
    d.consumir.and.returnValue(
      throwError(
        () =>
          new HttpErrorResponse({ status: 409, error: { message: 'Existencias insuficientes' } }),
      ),
    );
    boton('Registrar consumo')[0].click();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="error"]')?.textContent).toContain(
      'Existencias insuficientes',
    );
    d.consumir.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    boton('Registrar consumo')[0].click();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="error"]')?.textContent).toContain(
      'No se pudo completar',
    );
  });

  it('recepción no ve casilla en toallas y kits y se le explica por qué', async () => {
    await crear();
    await elegir();
    const filas = Array.from(el.querySelectorAll('tbody tr'));
    expect(filas[0].querySelector('input')).toBeNull();
    expect(filas[1].querySelector('input')).not.toBeNull();
    expect(el.querySelector('[data-testid="nota-permisos"]')?.textContent).toContain(
      'lo hace el administrador',
    );
  });

  it('el administrador ve casilla en todas las filas y no ve la nota', async () => {
    await crear({ admin: true });
    await elegir();
    expect(el.querySelectorAll('tbody input').length).toBe(2);
    expect(el.querySelector('[data-testid="nota-permisos"]')).toBeNull();
  });

  it('valida la cantidad del consumo antes de llamar al backend', async () => {
    await crear();
    await elegir();
    fixture.componentInstance['cantidades'][3] = 5;
    boton('Registrar consumo')[0].click();
    fixture.detectChanges();
    expect(d.consumir).not.toHaveBeenCalled();
    expect(el.querySelector('[data-testid="error"]')?.textContent).toContain('Solo quedan 2');
    fixture.componentInstance['cantidades'][3] = 1.5;
    boton('Registrar consumo')[0].click();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="error"]')?.textContent).toContain('entero de 1 o más');
  });

  it('un artículo agotado no se puede consumir', async () => {
    await crear();
    d.existencias.and.returnValue(
      of([{ item_id: 3, name: 'Agua', category: 'MINIBAR', quantity: 0, min_quantity: 2 }]),
    );
    await elegir();
    const [agotado] = boton('Agotado');
    expect(agotado.disabled).toBeTrue();
    fixture.componentInstance['consumir']({
      item_id: 3,
      name: 'Agua',
      category: 'MINIBAR',
      quantity: 0,
      min_quantity: 2,
    });
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="error"]')?.textContent).toContain('debe reponerlo');
  });

  it('tolera fallas al cargar', async () => {
    await crear();
    d.existencias.and.returnValue(throwError(() => new Error('x')));
    d.consumos.and.returnValue(throwError(() => new Error('x')));
    d.bajas.and.returnValue(throwError(() => new Error('x')));
    r.estadias.and.returnValue(throwError(() => new Error('x')));
    r.habitaciones.and.returnValue(throwError(() => new Error('x')));
    fixture.componentInstance.ngOnInit();
    await elegir();
    expect(el.querySelector('[data-testid="error"]')?.textContent).toContain('No pudimos cargar');
    fixture.componentInstance['habitacionId'] = null;
    fixture.componentInstance['elegir']();
  });
});

describe('DotacionService', () => {
  it('llama a /supplies y /consumptions', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const s = TestBed.inject(DotacionService);
    const http = TestBed.inject(HttpTestingController);
    s.existencias(7).subscribe();
    s.reponer(7, 1, 5).subscribe();
    s.bajas().subscribe();
    s.consumir(7, 3, 1, 9).subscribe();
    s.consumir(7, 3, 1, null).subscribe();
    s.consumos(7).subscribe();
    const reqs = http.match(() => true);
    expect(
      reqs.map(
        (q) => `${q.request.method} ${q.request.urlWithParams.replace(/^https?:\/\/[^/]+/, '')}`,
      ),
    ).toEqual([
      'GET /supplies/rooms/7/stock',
      'PUT /supplies/rooms/7/stock/1',
      'GET /supplies/low-stock',
      'POST /consumptions',
      'POST /consumptions',
      'GET /consumptions?room_id=7',
    ]);
    expect(reqs[3].request.body).toEqual({
      room_id: 7,
      item_id: 3,
      quantity: 1,
      reservation_id: 9,
    });
    expect(reqs[4].request.body).toEqual({ room_id: 7, item_id: 3, quantity: 1 });
  });
});
