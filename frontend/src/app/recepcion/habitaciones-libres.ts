import { CurrencyPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { hoyLocal, validarFechas } from '../catalogo/catalogo';
import { CatalogoService, TipoHabitacion } from '../catalogo/catalogo.service';
import { DisponibilidadService, HabitacionLibre } from './disponibilidad.service';

/** Fecha AAAA-MM-DD sumándole días. */
export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

@Component({
  selector: 'app-habitaciones-libres',
  imports: [ReactiveFormsModule, CurrencyPipe],
  templateUrl: './habitaciones-libres.html',
  styleUrl: './habitaciones-libres.css',
})
export class HabitacionesLibres implements OnInit {
  private readonly disponibilidad = inject(DisponibilidadService);
  private readonly catalogo = inject(CatalogoService);

  protected readonly hoy = hoyLocal();
  protected readonly form = inject(NonNullableFormBuilder).group(
    {
      // Por defecto: esta noche.
      llegada: [this.hoy, Validators.required],
      salida: [sumarDias(this.hoy, 1), Validators.required],
      tipoId: [null as number | null],
      huespedes: [null as number | null, Validators.min(1)],
    },
    { validators: validarFechas },
  );

  protected readonly tipos = signal<TipoHabitacion[]>([]);
  protected readonly libres = signal<HabitacionLibre[] | null>(null);
  protected readonly cargando = signal(false);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.catalogo.listar().subscribe({
      next: (tipos) => this.tipos.set(tipos),
      error: () => this.tipos.set([]),
    });
    this.buscar();
  }

  protected buscar(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.cargando.set(true);
    this.error.set(null);
    this.disponibilidad.libres(this.form.getRawValue()).subscribe({
      next: (libres) => {
        this.libres.set(libres);
        this.cargando.set(false);
      },
      error: (err: unknown) => {
        this.cargando.set(false);
        this.libres.set(null);
        const mensaje =
          err instanceof HttpErrorResponse && err.status === 400
            ? (err.error as { message?: string } | null)?.message
            : undefined;
        this.error.set(mensaje ?? 'No pudimos consultar la disponibilidad.');
      },
    });
  }
}
