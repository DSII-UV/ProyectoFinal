import { CurrencyPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import {
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Observable } from 'rxjs';
import {
  ESTADOS_HABITACION,
  EstadoHabitacion,
  HabitacionInventario,
  InventarioService,
  TipoInventario,
} from './inventario.service';

export const NOMBRES_ESTADO: Record<EstadoHabitacion, string> = {
  DISPONIBLE: 'Disponible',
  OCUPADA: 'Ocupada',
  EN_LIMPIEZA: 'En limpieza',
  EN_MANTENIMIENTO: 'En mantenimiento',
};

function mensaje(err: unknown, generico: string): string {
  if (err instanceof HttpErrorResponse && err.status >= 400 && err.status < 500) {
    const m = (err.error as { message?: string | string[] } | null)?.message;
    if (Array.isArray(m)) return m.join('. ');
    if (m) return m;
  }
  return generico;
}

/** RF-04 Inventario: CRUD de tipos y habitaciones con estado operativo. */
@Component({
  selector: 'app-inventario',
  imports: [ReactiveFormsModule, FormsModule, CurrencyPipe],
  templateUrl: './inventario.html',
  styleUrl: './inventario.css',
})
export class Inventario implements OnInit {
  private readonly servicio = inject(InventarioService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly estados = ESTADOS_HABITACION;
  protected readonly nombres = NOMBRES_ESTADO;

  protected readonly tipos = signal<TipoInventario[]>([]);
  protected readonly habitaciones = signal<HabitacionInventario[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);

  protected readonly formTipo = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(50)]],
    description: [''],
    capacity: [2, [Validators.required, Validators.min(1)]],
    nightly_rate: [150000, [Validators.required, Validators.min(1)]],
    amenities: [''],
  });

  protected readonly formHabitacion = this.fb.group({
    number: ['', [Validators.required, Validators.maxLength(10)]],
    floor: [1, [Validators.required, Validators.min(0)]],
    type_id: [null as number | null, Validators.required],
  });

  ngOnInit(): void {
    this.cargar();
  }

  protected cargar(): void {
    this.servicio.tipos().subscribe({
      next: (t) => this.tipos.set(t),
      error: () => this.error.set('No pudimos cargar los tipos de habitación.'),
    });
    this.servicio.habitaciones().subscribe({
      next: (h) => this.habitaciones.set(h),
      error: () => this.error.set('No pudimos cargar las habitaciones.'),
    });
  }

  protected crearTipo(): void {
    if (this.formTipo.invalid) {
      this.formTipo.markAllAsTouched();
      return;
    }
    const v = this.formTipo.getRawValue();
    this.ejecutar(
      this.servicio.crearTipo({
        ...v,
        amenities: v.amenities
          .split(',')
          .map((a) => a.trim())
          .filter(Boolean),
      }),
      `Tipo ${v.name} creado.`,
      () => this.formTipo.reset(),
    );
  }

  protected guardarTipo(t: TipoInventario): void {
    this.ejecutar(
      this.servicio.actualizarTipo(t.id, {
        capacity: Number(t.capacity),
        nightly_rate: Number(t.nightly_rate),
      }),
      `Tipo ${t.name} actualizado.`,
    );
  }

  protected borrarTipo(t: TipoInventario): void {
    if (!confirm(`¿Borrar el tipo ${t.name}?`)) return;
    this.ejecutar(this.servicio.borrarTipo(t.id), `Tipo ${t.name} borrado.`);
  }

  protected crearHabitacion(): void {
    if (this.formHabitacion.invalid) {
      this.formHabitacion.markAllAsTouched();
      return;
    }
    const v = this.formHabitacion.getRawValue();
    this.ejecutar(
      this.servicio.crearHabitacion({ number: v.number, floor: v.floor, type_id: v.type_id! }),
      `Habitación ${v.number} creada.`,
      () => this.formHabitacion.reset(),
    );
  }

  protected cambiarEstado(h: HabitacionInventario, estado: EstadoHabitacion): void {
    this.ejecutar(
      this.servicio.cambiarEstado(h.id, estado),
      `Habitación ${h.number}: ${NOMBRES_ESTADO[estado].toLowerCase()}.`,
    );
  }

  protected borrarHabitacion(h: HabitacionInventario): void {
    if (!confirm(`¿Borrar la habitación ${h.number}?`)) return;
    this.ejecutar(this.servicio.borrarHabitacion(h.id), `Habitación ${h.number} borrada.`);
  }

  private ejecutar(accion: Observable<unknown>, exito: string, despues?: () => void): void {
    this.error.set(null);
    this.aviso.set(null);
    accion.subscribe({
      next: () => {
        this.aviso.set(exito);
        despues?.();
        this.cargar();
      },
      error: (err: unknown) => {
        this.error.set(mensaje(err, 'No se pudo completar la acción.'));
        this.cargar();
      },
    });
  }
}
