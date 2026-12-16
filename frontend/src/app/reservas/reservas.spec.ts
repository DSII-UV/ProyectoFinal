import { registerLocaleData } from '@angular/common';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localeEsCo from '@angular/common/locales/es-CO';
import { LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { CatalogoService } from '../catalogo/catalogo.service';
import { AuthService } from '../core/auth.service';
import { Reservas, mensajeError } from './reservas';
import { NuevaReserva, Reserva, ReservasService } from './reservas.service';

registerLocaleData(localeEsCo);

const RESERVA: Reserva = {
  id: 1,
  codigo: 'HB-ABC234',
  habitacion: { id: 7, numero: '201', tipo: 'Doble' },
  huesped: { nombre: 'Ana', email: 'ana@x.com' },
  huespedes: 2,
  llegada: '2030-02-10',
  salida: '2030-02-12',
  noches: 2,
  nochesTemporadaAlta: 0,
  tarifa: 200000,
  total: 400000,
  cargoCancelacion: 0,
  estado: 'PENDIENTE',
  creadaEn: '2030-01-01T00:00:00Z',
};

describe('Reservas (RF-03)', () => {
  let fixture: ComponentFixture<Reservas>;
  let el: HTMLElement;
  let servicio: {
    listar: jasmine.Spy<() => Observable<Reserva[]>>;
    crear: jasmine.Spy<(r: NuevaReserva) => Observable<Reserva>>;
    cancelar: jasmine.Spy<(c: string) => Observable<Reserva>>;
  };

  const crear = async (
    opciones: {
      personal?: boolean;
      query?: Record<string, string>;
      lista?: Observable<Reserva[]>;
    } = {},
  ) => {
    servicio = {
      listar: jasmine.createSpy('listar').and.returnValue(opciones.lista ?? of([RESERVA])),
      crear: jasmine.createSpy('crear').and.returnValue(of(RESERVA)),
      cancelar: jasmine
        .createSpy('cancelar')
        .and.returnValue(of({ ...RESERVA, estado: 'CANCELADA' })),
    };
    await TestBed.configureTestingModule({
      imports: [Reservas],
      providers: [
        { provide: ReservasService, useValue: servicio },
        {
          provide: CatalogoService,
          useValue: {
            listar: () => of([{ id: 2, nombre: 'Doble', capacidad: 2, tarifa: 200000 }]),
          },
        },
        { provide: AuthService, useValue: { tieneRol: () => !!opciones.personal } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(opciones.query ?? {}) } },
        },
        { provide: LOCALE_ID, useValue: 'es-CO' },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(Reservas);
    el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  };

  const enviar = () => {
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  };

  it('lista mis reservas con su estado', async () => {
    await crear();
    expect(el.textContent).toContain('Mis reservas');
    expect(el.querySelector('tbody')?.textContent).toContain('HB-ABC234');
    expect(el.querySelector('.chip')?.textContent).toBe('Pendiente');
  });

  it('llega desde el catálogo con el tipo y las fechas ya elegidos y reserva', async () => {
    await crear({
      query: { tipoId: '2', llegada: '2030-02-10', salida: '2030-02-12', huespedes: '2' },
    });
    enviar();
    expect(servicio.crear).toHaveBeenCalledWith({
      tipoId: 2,
      llegada: '2030-02-10',
      salida: '2030-02-12',
      huespedes: 2,
    });
    expect(el.querySelector('[data-testid="creada"]')?.textContent).toContain('HB-ABC234');
    expect(servicio.listar).toHaveBeenCalledTimes(2);
  });

  it('no envía si faltan datos', async () => {
    await crear();
    enviar();
    expect(servicio.crear).not.toHaveBeenCalled();
    expect(el.textContent).toContain('Elige el tipo de habitación');
  });

  it('recepción debe indicar nombre y correo del huésped', async () => {
    await crear({
      personal: true,
      query: { tipoId: '2', llegada: '2030-02-10', salida: '2030-02-12' },
    });
    expect(el.textContent).toContain('Todas las reservas');
    enviar();
    expect(servicio.crear).not.toHaveBeenCalled();
    expect(el.querySelector('[data-testid="error"]')?.textContent).toContain('nombre y el correo');

    fixture.componentInstance['form'].patchValue({
      nombreHuesped: 'Luis',
      emailHuesped: 'luis@x.com',
    });
    enviar();
    expect(servicio.crear).toHaveBeenCalledWith(
      jasmine.objectContaining({ nombreHuesped: 'Luis', emailHuesped: 'luis@x.com' }),
    );
  });

  it('muestra el mensaje del backend si la reserva falla', async () => {
    await crear({ query: { tipoId: '2', llegada: '2030-02-10', salida: '2030-02-12' } });
    servicio.crear.and.returnValue(
      throwError(
        () =>
          new HttpErrorResponse({ status: 409, error: { message: 'No hay habitaciones libres' } }),
      ),
    );
    enviar();
    expect(el.querySelector('[data-testid="error"]')?.textContent).toContain(
      'No hay habitaciones libres',
    );
  });

  it('cancela una reserva pendiente tras confirmar', async () => {
    await crear();
    spyOn(window, 'confirm').and.returnValues(false, true);
    const boton = el.querySelector<HTMLButtonElement>('tbody button')!;
    boton.click();
    expect(servicio.cancelar).not.toHaveBeenCalled();
    boton.click();
    expect(servicio.cancelar).toHaveBeenCalledWith('HB-ABC234');
  });

  it('avisa si la cancelación falla o la lista no carga', async () => {
    await crear({ lista: throwError(() => new Error('caída')) });
    expect(el.textContent).toContain('No pudimos cargar las reservas');
  });

  it('mensajeError usa el texto del backend o uno genérico', () => {
    const e = (status: number, error: unknown) => new HttpErrorResponse({ status, error });
    expect(mensajeError(e(400, { message: ['a', 'b'] }), 'x')).toBe('a. b');
    expect(mensajeError(e(409, { message: 'ocupada' }), 'x')).toBe('ocupada');
    expect(mensajeError(e(500, { message: 'interno' }), 'x')).toBe('x');
    expect(mensajeError(e(404, null), 'x')).toBe('x');
  });
});

describe('ReservasService', () => {
  it('llama a los endpoints de /reservas', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const s = TestBed.inject(ReservasService);
    const http = TestBed.inject(HttpTestingController);
    s.listar().subscribe();
    s.listar('CONFIRMADA').subscribe();
    s.crear({ tipoId: 1, llegada: 'a', salida: 'b', huespedes: 1 }).subscribe();
    s.cancelar('HB-1').subscribe();
    const reqs = http.match(() => true);
    expect(
      reqs.map(
        (r) =>
          `${r.request.method} ${r.request.urlWithParams.replace(/^.*\/reservas/, '/reservas')}`,
      ),
    ).toEqual([
      'GET /reservas',
      'GET /reservas?estado=CONFIRMADA',
      'POST /reservas',
      'PATCH /reservas/HB-1/cancelar',
    ]);
  });
});
