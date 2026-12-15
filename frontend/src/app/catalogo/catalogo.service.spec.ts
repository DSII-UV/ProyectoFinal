import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { CatalogoService, aParams } from './catalogo.service';

describe('CatalogoService', () => {
  it('aParams omite los filtros vacíos', () => {
    const params = aParams({
      llegada: '2026-12-20',
      salida: '',
      huespedes: 2,
      tipoId: null,
      precioMin: 0,
      precioMax: undefined,
    });
    expect(params.keys()).toEqual(['llegada', 'huespedes', 'precioMin']);
    expect(params.get('huespedes')).toBe('2');
    expect(params.get('precioMin')).toBe('0');
  });

  it('listar consulta GET /catalogo con los filtros', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);

    TestBed.inject(CatalogoService).listar({ huespedes: 3 }).subscribe();
    const req = http.expectOne((r) => r.url === `${environment.apiUrl}/catalogo`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('huespedes')).toBe('3');
    req.flush([]);

    TestBed.inject(CatalogoService).listar().subscribe();
    expect(
      http.expectOne((r) => r.url === `${environment.apiUrl}/catalogo`).request.params.keys(),
    ).toEqual([]);
    http.verify();
  });
});
