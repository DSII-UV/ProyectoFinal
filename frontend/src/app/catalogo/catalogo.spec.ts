import { registerLocaleData } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import localeEsCo from '@angular/common/locales/es-CO';
import { LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import { provideRouter } from '@angular/router';
import { Observable, Subject, of, throwError } from 'rxjs';
import { Catalogo, hoyLocal, validarFechas, validarPrecios } from './catalogo';
import { CatalogoService, FiltrosCatalogo, TipoHabitacion } from './catalogo.service';

const tipo = (id: number, nombre: string, tarifa: number, extra: Partial<TipoHabitacion> = {}) =>
  ({
    id,
    nombre,
    descripcion: `Descripción ${nombre}`,
    capacidad: id,
    tarifa,
    amenidades: ['WiFi', 'TV'],
    imagenes: [`/habitaciones/${nombre}-1.svg`, `/habitaciones/${nombre}-2.svg`],
    habitacionesLibres: 5,
    ...extra,
  }) as TipoHabitacion;

registerLocaleData(localeEsCo);

const TODOS = [tipo(1, 'Sencilla', 120000), tipo(2, 'Doble', 200000), tipo(3, 'Suite', 380000)];

const dias = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return hoyLocal(d);
};

describe('Catalogo (RF-01)', () => {
  let fixture: ComponentFixture<Catalogo>;
  let el: HTMLElement;
  let listar: jasmine.Spy<(f?: FiltrosCatalogo) => Observable<TipoHabitacion[]>>;

  const crear = async (respuesta: Observable<TipoHabitacion[]> = of(TODOS)) => {
    listar = jasmine.createSpy('listar').and.returnValue(respuesta);
    await TestBed.configureTestingModule({
      imports: [Catalogo],
      providers: [
        provideRouter([]),
        { provide: CatalogoService, useValue: { listar } },
        { provide: LOCALE_ID, useValue: 'es-CO' },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(Catalogo);
    el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  };

  const escribir = (id: string, valor: string) => {
    const input = el.querySelector<HTMLInputElement>(`#${id}`)!;
    input.value = valor;
    input.dispatchEvent(new Event('input'));
  };
  /** Elige la opción número `indice` del selector de tipo (0 = Todos). */
  const elegirTipo = (indice: number) => {
    const select = el.querySelector<HTMLSelectElement>('#tipoId')!;
    select.selectedIndex = indice;
    select.dispatchEvent(new Event('change'));
  };
  const enviar = () => {
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  };
  const tarjetas = () => el.querySelectorAll('[data-testid="tipo"]');
  const nombres = () => Array.from(tarjetas()).map((t) => t.querySelector('h3')?.textContent);

  it('al abrir muestra todos los tipos con capacidad, amenidades, tarifa e imagen', async () => {
    await crear();
    expect(listar).toHaveBeenCalledWith();
    expect(nombres()).toEqual(['Sencilla', 'Doble', 'Suite']);

    const suite = tarjetas()[2];
    expect(suite.textContent).toContain('Hasta 3 personas');
    expect(suite.textContent).toContain('WiFi');
    expect(suite.textContent).toContain('380.000');
    expect(suite.querySelector('img')?.getAttribute('src')).toBe('/habitaciones/Suite-1.svg');
    expect(el.textContent).toContain('3 tipos de habitación');
  });

  it('llena el selector de tipo con los tipos disponibles', async () => {
    await crear();
    const opciones = Array.from(el.querySelectorAll('#tipoId option')).map((o) => o.textContent);
    expect(opciones).toEqual(['Todos', 'Sencilla', 'Doble', 'Suite']);
  });

  it('envía todos los filtros y muestra el subtotal por noches', async () => {
    await crear();
    listar.and.returnValue(of([tipo(2, 'Doble', 200000, { noches: 3, subtotal: 600000 })]));

    escribir('llegada', dias(5));
    escribir('salida', dias(8));
    escribir('huespedes', '2');
    elegirTipo(2); // Doble
    escribir('precioMin', '100000');
    escribir('precioMax', '250000');
    enviar();

    expect(listar).toHaveBeenCalledWith({
      llegada: dias(5),
      salida: dias(8),
      huespedes: 2,
      tipoId: 2,
      precioMin: 100000,
      precioMax: 250000,
    });
    expect(nombres()).toEqual(['Doble']);
    expect(el.querySelector('[data-testid="subtotal"]')?.textContent).toContain('3 noches');
    expect(el.querySelector('[data-testid="subtotal"]')?.textContent).toContain('600.000');
    expect(el.textContent).toContain('1 tipo de habitación');
  });

  it('el botón Reservar lleva las fechas buscadas', async () => {
    await crear();
    escribir('llegada', dias(5));
    escribir('salida', dias(7));
    escribir('huespedes', '2');
    enviar();
    const href = el.querySelector('a.boton[href^="/reservas"]')?.getAttribute('href');
    expect(href).toBe(`/reservas?tipoId=1&llegada=${dias(5)}&salida=${dias(7)}&huespedes=2`);
  });

  it('no consulta la API si la salida es antes de la llegada', async () => {
    await crear();
    listar.calls.reset();
    escribir('llegada', dias(5));
    escribir('salida', dias(3));
    enviar();
    expect(listar).not.toHaveBeenCalled();
    expect(el.textContent).toContain('La salida debe ser después de la llegada');
  });

  it('no consulta la API con 0 huéspedes', async () => {
    await crear();
    listar.calls.reset();
    escribir('huespedes', '0');
    enviar();
    expect(listar).not.toHaveBeenCalled();
    expect(el.textContent).toContain('al menos 1 huésped');
  });

  it('muestra un mensaje cuando ningún tipo cumple los filtros', async () => {
    await crear();
    listar.and.returnValue(of([]));
    escribir('precioMax', '1000');
    enviar();
    expect(tarjetas().length).toBe(0);
    expect(el.textContent).toContain('No hay habitaciones que cumplan esos filtros');
  });

  it('Limpiar vuelve a mostrar todo sin llamar otra vez a la API', async () => {
    await crear();
    listar.and.returnValue(of([TODOS[0]]));
    escribir('huespedes', '1');
    enviar();
    expect(nombres()).toEqual(['Sencilla']);

    listar.calls.reset();
    el.querySelector<HTMLButtonElement>('button[type="button"].boton-secundario')!.click();
    fixture.detectChanges();
    expect(nombres()).toEqual(['Sencilla', 'Doble', 'Suite']);
    expect(el.querySelector<HTMLInputElement>('#huespedes')!.value).toBe('');
    expect(listar).not.toHaveBeenCalled();
  });

  it('la galería cambia de imagen con los puntos', async () => {
    await crear();
    const doble = tarjetas()[1];
    doble.querySelectorAll<HTMLButtonElement>('.miniaturas button')[1].click();
    fixture.detectChanges();
    expect(doble.querySelector('img')?.getAttribute('src')).toBe('/habitaciones/Doble-2.svg');
    expect(tarjetas()[0].querySelector('img')?.getAttribute('src')).toBe(
      '/habitaciones/Sencilla-1.svg',
    );
  });

  it('un tipo sin imágenes muestra un recuadro', async () => {
    await crear(of([tipo(1, 'Sencilla', 1, { imagenes: [] })]));
    expect(el.querySelector('.sin-imagen')).not.toBeNull();
  });

  it('muestra "Buscando…" mientras espera a la API', async () => {
    const respuesta = new Subject<TipoHabitacion[]>();
    await crear(respuesta);
    expect(el.textContent).toContain('Buscando habitaciones');
    respuesta.next(TODOS);
    fixture.detectChanges();
    expect(tarjetas().length).toBe(3);
  });

  it('muestra el mensaje de validación que devuelve la API (400)', async () => {
    await crear();
    listar.and.returnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            error: { message: 'La llegada no puede ser en el pasado' },
          }),
      ),
    );
    escribir('huespedes', '2');
    enviar();
    expect(el.querySelector('.alerta')?.textContent).toContain(
      'La llegada no puede ser en el pasado',
    );
  });

  it('muestra un error genérico si la API no responde', async () => {
    await crear(throwError(() => new HttpErrorResponse({ status: 0 })));
    expect(el.textContent).toContain('No pudimos cargar el catálogo');
    expect(tarjetas().length).toBe(0);
  });
});

describe('validadores del catálogo', () => {
  const grupo = (v: Record<string, unknown>) =>
    new FormGroup(
      Object.fromEntries(Object.entries(v).map(([k, val]) => [k, new FormControl(val)])),
    );

  it('validarFechas', () => {
    expect(validarFechas(grupo({ llegada: '', salida: '' }))).toBeNull();
    expect(validarFechas(grupo({ llegada: dias(1), salida: '' }))).toEqual({
      fechasIncompletas: true,
    });
    expect(validarFechas(grupo({ llegada: dias(-1), salida: dias(2) }))).toEqual({
      llegadaPasada: true,
    });
    expect(validarFechas(grupo({ llegada: dias(2), salida: dias(2) }))).toEqual({
      salidaAntes: true,
    });
    expect(validarFechas(grupo({ llegada: dias(0), salida: dias(1) }))).toBeNull();
  });

  it('validarPrecios', () => {
    expect(validarPrecios(grupo({ precioMin: 500, precioMax: 100 }))).toEqual({
      preciosInvertidos: true,
    });
    expect(validarPrecios(grupo({ precioMin: 100, precioMax: 500 }))).toBeNull();
    expect(validarPrecios(grupo({ precioMin: null, precioMax: 100 }))).toBeNull();
  });
});
