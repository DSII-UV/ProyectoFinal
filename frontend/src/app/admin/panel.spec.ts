import { registerLocaleData } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localeEsCo from '@angular/common/locales/es-CO';
import { LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { Panel } from './panel';
import { Panel as DatosPanel, PanelService } from './panel.service';

registerLocaleData(localeEsCo);

const DATOS: DatosPanel = {
  hoy: {
    fecha: '2026-12-16',
    habitaciones: 15,
    ocupadas: 3,
    porcentaje: 20,
    llegadas: 2,
    salidas: 1,
    existenciasBajas: 1,
  },
  ocupacionDiaria: [
    { fecha: '2026-12-01', ocupadas: 3, porcentaje: 20 },
    { fecha: '2026-12-02', ocupadas: 0, porcentaje: 0 },
  ],
  ingresosPorMes: [
    { mes: '2026-01', hospedaje: 0, consumos: 0, cancelaciones: 0, total: 0 },
    { mes: '2026-12', hospedaje: 1000000, consumos: 20000, cancelaciones: 0, total: 1020000 },
  ],
  reservasPorEstado: { PENDIENTE: 1, CONFIRMADA: 3, EN_CURSO: 0, FINALIZADA: 0, CANCELADA: 0 },
};

describe('Panel (RF-07)', () => {
  let fixture: ComponentFixture<Panel>;
  let el: HTMLElement;
  let servicio: jasmine.SpyObj<PanelService>;

  const crear = async (falla = false) => {
    servicio = jasmine.createSpyObj<PanelService>('PanelService', ['panel', 'existenciasBajas']);
    servicio.panel.and.returnValue(falla ? throwError(() => new Error('x')) : of(DATOS));
    servicio.existenciasBajas.and.returnValue(
      falla
        ? throwError(() => new Error('x'))
        : of([{ room_number: '101', item_name: 'Agua', quantity: 1, min_quantity: 2 }]),
    );
    await TestBed.configureTestingModule({
      imports: [Panel],
      providers: [
        { provide: PanelService, useValue: servicio },
        { provide: LOCALE_ID, useValue: 'es-CO' },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(Panel);
    el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  };

  it('muestra el resumen de hoy, la ocupación diaria, los ingresos y los estados', async () => {
    await crear();
    expect(el.querySelector('[data-testid="ocupacion-hoy"]')?.textContent).toContain('20');
    expect(el.querySelectorAll('.diaria .barra').length).toBe(2);
    expect(el.querySelectorAll('.ingresos .barra').length).toBe(2);
    expect(el.querySelector('[data-testid="total-anio"]')?.textContent).toContain('1.020.000');
    expect(el.querySelector('[data-testid="estado-CONFIRMADA"]')?.textContent).toBe('3');
    expect(el.querySelector('.bajas')?.textContent).toContain('Habitación 101: Agua');
  });

  it('vuelve a consultar al cambiar de mes e ignora valores inválidos', async () => {
    await crear();
    fixture.componentInstance['mes'] = '2027-02';
    fixture.componentInstance['cargar']();
    expect(servicio.panel).toHaveBeenCalledWith('2027-02');
    fixture.componentInstance['mes'] = '';
    fixture.componentInstance['cargar']();
    expect(servicio.panel).toHaveBeenCalledTimes(2);
  });

  it('avisa si el panel no carga', async () => {
    await crear(true);
    expect(el.querySelector('.alerta')?.textContent).toContain('No pudimos cargar el panel');
    expect(el.querySelector('.bajas')).toBeNull();
  });

  it('sin reservas los porcentajes quedan en 0', async () => {
    await crear();
    fixture.componentInstance['datos'].set({
      ...DATOS,
      reservasPorEstado: { PENDIENTE: 0, CONFIRMADA: 0, EN_CURSO: 0, FINALIZADA: 0, CANCELADA: 0 },
    });
    expect(fixture.componentInstance['estados']().every((e) => e.porcentaje === 0)).toBeTrue();
    fixture.componentInstance['datos'].set(null);
    expect(fixture.componentInstance['estados']()).toEqual([]);
    expect(fixture.componentInstance['ingresos']()).toEqual([]);
  });
});

describe('PanelService', () => {
  it('consulta /panel y /supplies/low-stock', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const s = TestBed.inject(PanelService);
    const http = TestBed.inject(HttpTestingController);
    s.panel('2026-12').subscribe();
    s.existenciasBajas().subscribe();
    expect(
      http.match(() => true).map((r) => r.request.urlWithParams.replace(/^https?:\/\/[^/]+/, '')),
    ).toEqual(['/panel?mes=2026-12', '/supplies/low-stock']);
  });
});
