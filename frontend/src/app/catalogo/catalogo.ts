import { CurrencyPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CatalogoService, FiltrosCatalogo, TipoHabitacion } from './catalogo.service';

/** Fecha de hoy en formato AAAA-MM-DD según la hora local. */
export function hoyLocal(fecha = new Date()): string {
  const local = new Date(fecha.getTime() - fecha.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

/** Valida el rango de fechas igual que el backend (para avisar antes de enviar). */
export function validarFechas(grupo: AbstractControl): ValidationErrors | null {
  const llegada = grupo.get('llegada')?.value as string;
  const salida = grupo.get('salida')?.value as string;
  if (!llegada && !salida) return null;
  if (!llegada || !salida) return { fechasIncompletas: true };
  if (llegada < hoyLocal()) return { llegadaPasada: true };
  if (salida <= llegada) return { salidaAntes: true };
  return null;
}

export function validarPrecios(grupo: AbstractControl): ValidationErrors | null {
  const min = grupo.get('precioMin')?.value as number | null;
  const max = grupo.get('precioMax')?.value as number | null;
  return min !== null && max !== null && min > max ? { preciosInvertidos: true } : null;
}

@Component({
  selector: 'app-catalogo',
  imports: [ReactiveFormsModule, CurrencyPipe, RouterLink],
  templateUrl: './catalogo.html',
  styleUrl: './catalogo.css',
})
export class Catalogo implements OnInit {
  private readonly catalogo = inject(CatalogoService);

  protected readonly hoy = hoyLocal();
  protected readonly filtros = inject(NonNullableFormBuilder).group(
    {
      llegada: [''],
      salida: [''],
      huespedes: [null as number | null, Validators.min(1)],
      tipoId: [null as number | null],
      precioMin: [null as number | null, Validators.min(0)],
      precioMax: [null as number | null, Validators.min(0)],
    },
    { validators: [validarFechas, validarPrecios] },
  );

  /** Todos los tipos (sin filtrar) para llenar el selector de tipo. */
  protected readonly tipos = signal<TipoHabitacion[]>([]);
  protected readonly resultados = signal<TipoHabitacion[]>([]);
  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  /** Imagen seleccionada en la galería de cada tarjeta: id del tipo → índice. */
  protected readonly imagenActiva = signal<Record<number, number>>({});
  /** Filtros con los que se hizo la última búsqueda (para el botón Reservar). */
  protected readonly buscados = signal<FiltrosCatalogo>({});

  ngOnInit(): void {
    this.catalogo.listar().subscribe({
      next: (tipos) => {
        this.tipos.set(tipos);
        this.resultados.set(tipos);
        this.cargando.set(false);
      },
      error: (err: unknown) => this.mostrarError(err),
    });
  }

  protected buscar(): void {
    if (this.filtros.invalid) {
      this.filtros.markAllAsTouched();
      return;
    }
    const valores = this.filtros.getRawValue();
    this.cargando.set(true);
    this.error.set(null);
    this.catalogo.listar(valores).subscribe({
      next: (tipos) => {
        this.resultados.set(tipos);
        this.buscados.set(valores);
        this.cargando.set(false);
      },
      error: (err: unknown) => this.mostrarError(err),
    });
  }

  protected limpiar(): void {
    this.filtros.reset();
    this.buscados.set({});
    this.error.set(null);
    this.resultados.set(this.tipos());
  }

  protected verImagen(tipoId: number, indice: number): void {
    this.imagenActiva.update((actual) => ({ ...actual, [tipoId]: indice }));
  }

  protected indiceImagen(tipoId: number): number {
    return this.imagenActiva()[tipoId] ?? 0;
  }

  /** Query params para pasar a la pantalla de reservas (RF-03). */
  protected paramsReserva(tipo: TipoHabitacion): Record<string, string | number> {
    const { llegada, salida, huespedes } = this.buscados();
    const params: Record<string, string | number> = { tipoId: tipo.id };
    if (llegada) params['llegada'] = llegada;
    if (salida) params['salida'] = salida;
    if (huespedes) params['huespedes'] = huespedes;
    return params;
  }

  private mostrarError(err: unknown): void {
    this.cargando.set(false);
    const mensaje =
      err instanceof HttpErrorResponse && err.status === 400
        ? (err.error as { message?: string } | null)?.message
        : undefined;
    this.error.set(mensaje ?? 'No pudimos cargar el catálogo. Intenta de nuevo.');
  }
}
