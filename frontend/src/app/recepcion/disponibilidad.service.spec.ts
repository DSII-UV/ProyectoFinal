import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { DisponibilidadService, moverMes } from './disponibilidad.service';

describe('DisponibilidadService', () => {
  let service: DisponibilidadService;
  let http: HttpTestingController;
  const URL = `${environment.apiUrl}/disponibilidad`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(DisponibilidadService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('calendario pide GET /disponibilidad/calendario?mes=', () => {
    service.calendario('2026-12').subscribe();
    const req = http.expectOne((r) => r.url === `${URL}/calendario`);
    expect(req.request.params.get('mes')).toBe('2026-12');
    req.flush({});
  });

  it('libres pide GET /disponibilidad con los filtros no vacíos', () => {
    service
      .libres({ llegada: '2026-12-20', salida: '2026-12-22', tipoId: null, huespedes: 2 })
      .subscribe();
    const req = http.expectOne((r) => r.url === URL);
    expect(req.request.params.keys()).toEqual(['llegada', 'salida', 'huespedes']);
    req.flush([]);
  });

  it('moverMes cruza años en ambos sentidos', () => {
    expect(moverMes('2026-12', 1)).toBe('2027-01');
    expect(moverMes('2027-01', -1)).toBe('2026-12');
    expect(moverMes('2026-05', 0)).toBe('2026-05');
  });
});
