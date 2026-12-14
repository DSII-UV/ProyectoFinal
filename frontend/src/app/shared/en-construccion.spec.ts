import { TestBed } from '@angular/core/testing';
import { EnConstruccion } from './en-construccion';

describe('EnConstruccion', () => {
  it('muestra el título y el RF de la ruta', () => {
    const fixture = TestBed.createComponent(EnConstruccion);
    fixture.componentRef.setInput('titulo', 'Recepción');
    fixture.componentRef.setInput('rf', 'RF-06');
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h2')?.textContent).toBe('Recepción');
    expect(el.textContent).toContain('RF-06');
  });
});
