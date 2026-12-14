import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { InfoVersion, SIN_DATOS, VersionService, commitCorto } from './version.service';

describe('VersionService', () => {
  let service: VersionService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(VersionService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lee la versión del frontend de /version.json', () => {
    let v: InfoVersion | undefined;
    service.frontend().subscribe((r) => (v = r));
    http.expectOne('/version.json').flush({ version: '0.2.0', commit: 'abc' });
    expect(v).toEqual({ version: '0.2.0', commit: 'abc' });
  });

  it('lee la versión de la API de /version', () => {
    let v: InfoVersion | undefined;
    service.backend().subscribe((r) => (v = r));
    http.expectOne(`${environment.apiUrl}/version`).flush({ version: '0.2.0', commit: 'def' });
    expect(v?.commit).toBe('def');
  });

  it('si falla muestra ? en lugar de romper la página', () => {
    let front: InfoVersion | undefined;
    let api: InfoVersion | undefined;
    service.frontend().subscribe((r) => (front = r));
    service.backend().subscribe((r) => (api = r));
    http.expectOne('/version.json').flush('', { status: 404, statusText: 'Not Found' });
    http.expectOne(`${environment.apiUrl}/version`).error(new ProgressEvent('error'));
    expect(front).toEqual(SIN_DATOS);
    expect(api).toEqual(SIN_DATOS);
  });

  it('commitCorto deja 7 caracteres', () => {
    expect(commitCorto('0123456789abcdef')).toBe('0123456');
    expect(commitCorto('local')).toBe('local');
  });
});
