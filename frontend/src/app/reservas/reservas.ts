import { CurrencyPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { hoyLocal, validarFechas } from '../catalogo/catalogo';
import { CatalogoService, TipoHabitacion } from '../catalogo/catalogo.service';
import { AuthService } from '../core/auth.service';
import { EstadoReserva, Reserva, ReservasService } from './reservas.service';

export const NOMBRES_ESTADO: Record<EstadoReserva, string> = {
  PENDIENTE: 'Pendiente',
  CONFIRMADA: 'Confirmada',
  EN_CURSO: 'En curso',
  FINALIZADA: 'Finalizada',
  CANCELADA: 'Cancelada',
};

/** Mensaje del backend (400/404/409) o uno genérico. */
export function mensajeError(err: unknown, generico: string): string {
  if (err instanceof HttpErrorResponse && err.status >= 400 && err.status < 500) {
    const m = (err.error as { message?: string | string[] } | null)?.message;
    if (Array.isArray(m)) return m.join('. ');
    if (m) return m;
  }
  return generico;
}

/** RF-03: el huésped reserva y ve sus reservas; recepción reserva para otros. */
@Component({
  selector: 'app-reservas',
  imports: [ReactiveFormsModule, CurrencyPipe],
  templateUrl: './reservas.html',
  styleUrl: './reservas.css',
})
export class Reservas implements OnInit {
  private readonly reservas = inject(ReservasService);
  private readonly catalogo = inject(CatalogoService);
  private readonly ruta = inject(ActivatedRoute);
  protected readonly auth = inject(AuthService);

  protected readonly hoy = hoyLocal();
  protected readonly estados = NOMBRES_ESTADO;
  protected readonly esPersonal = computed(() =>
    this.auth.tieneRol('RECEPCIONISTA', 'ADMINISTRADOR'),
  );

  protected readonly form = inject(NonNullableFormBuilder).group(
    {
      tipoId: [null as number | null, Validators.required],
      llegada: ['', Validators.required],
      salida: ['', Validators.required],
      huespedes: [1, [Validators.required, Validators.min(1)]],
      nombreHuesped: [''],
      emailHuesped: ['', Validators.email],
    },
    { validators: validarFechas },
  );

  protected readonly tipos = signal<TipoHabitacion[]>([]);
  protected readonly lista = signal<Reserva[] | null>(null);
  protected readonly enviando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly creada = signal<Reserva | null>(null);

  ngOnInit(): void {
    const q = this.ruta.snapshot.queryParamMap;
    const tipoId = Number(q.get('tipoId'));
    this.form.patchValue({
      tipoId: tipoId > 0 ? tipoId : null,
      llegada: q.get('llegada') ?? '',
      salida: q.get('salida') ?? '',
      huespedes: Number(q.get('huespedes')) || 1,
    });
    this.catalogo.listar().subscribe({
      next: (tipos) => this.tipos.set(tipos),
      error: () => this.tipos.set([]),
    });
    this.cargar();
  }

  protected cargar(): void {
    this.reservas.listar().subscribe({
      next: (lista) => this.lista.set(lista),
      error: () => {
        this.lista.set([]);
        this.error.set('No pudimos cargar las reservas.');
      },
    });
  }

  protected reservar(): void {
    const v = this.form.getRawValue();
    if (this.form.invalid || (this.esPersonal() && (!v.nombreHuesped || !v.emailHuesped))) {
      this.form.markAllAsTouched();
      this.error.set(
        this.esPersonal() && (!v.nombreHuesped || !v.emailHuesped)
          ? 'Indica el nombre y el correo del huésped.'
          : null,
      );
      return;
    }
    this.enviando.set(true);
    this.error.set(null);
    this.creada.set(null);
    this.reservas
      .crear({
        tipoId: v.tipoId!,
        llegada: v.llegada,
        salida: v.salida,
        huespedes: v.huespedes,
        ...(this.esPersonal()
          ? { nombreHuesped: v.nombreHuesped, emailHuesped: v.emailHuesped }
          : {}),
      })
      .subscribe({
        next: (reserva) => {
          this.enviando.set(false);
          this.creada.set(reserva);
          this.cargar();
        },
        error: (err: unknown) => {
          this.enviando.set(false);
          this.error.set(mensajeError(err, 'No pudimos crear la reserva.'));
        },
      });
  }

  protected cancelable(r: Reserva): boolean {
    return r.estado === 'PENDIENTE' || r.estado === 'CONFIRMADA';
  }

  protected cancelar(r: Reserva): void {
    if (!confirm(`¿Cancelar la reserva ${r.codigo}? Sin cargo hasta 48 h antes de la llegada.`)) {
      return;
    }
    this.reservas.cancelar(r.codigo).subscribe({
      next: () => this.cargar(),
      error: (err: unknown) => this.error.set(mensajeError(err, 'No pudimos cancelar la reserva.')),
    });
  }
}
