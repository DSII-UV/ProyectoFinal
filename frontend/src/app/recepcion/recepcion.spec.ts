import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Recepcion } from './recepcion';

describe('Recepcion', () => {
  it('muestra las pestañas de calendario, habitaciones libres y estadías', () => {
    TestBed.configureTestingModule({ imports: [Recepcion], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(Recepcion);
    fixture.detectChanges();
    const enlaces = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('nav a'),
    ).map((a) => [a.textContent?.trim(), a.getAttribute('href')]);
    expect(enlaces).toEqual([
      ['Calendario de ocupación', '/calendario'],
      ['Habitaciones libres', '/disponibles'],
      ['Check-in y check-out', '/estadias'],
      ['Dotación y minibar', '/dotacion'],
    ]);
  });
});
