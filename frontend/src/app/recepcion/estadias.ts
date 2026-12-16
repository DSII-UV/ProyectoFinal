import { CurrencyPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';
import { Cuenta, Estadia, EstadoReserva, Habitacion, RecepcionService } from './recepcion.service';

const NOMBRES: Record<EstadoReserva, string> = {
  PENDIENTE: 'Pendiente',
  CONFIRMADA: 'Confirmada',
  EN_CURSO: 'En curso',
  FINALIZADA: 'Finalizada',
  CANCELADA: 'Cancelada',
};

function mensaje(err: unknown, generico: string): string {
  if (err instanceof HttpErrorResponse && err.status >= 400 && err.status < 500) {
    const m = (err.error as { message?: string } | null)?.message;
    if (m) return m;
  }
  return generico;
}

/** RF-06: check-in, check-out, cambio de habitación y cuenta en PDF. */
@Component({
  selector: 'app-estadias',
  imports: [FormsModule, CurrencyPipe],
  templateUrl: './estadias.html',
  styleUrl: './estadias.css',
})
export class Estadias implements OnInit {
  private readonly servicio = inject(RecepcionService);

  protected readonly nombres = NOMBRES;
  protected readonly estados = Object.keys(NOMBRES) as EstadoReserva[];
  protected filtro: EstadoReserva | null = null;

  protected readonly lista = signal<Estadia[] | null>(null);
  protected readonly habitaciones = signal<Habitacion[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly cuenta = signal<Cuenta | null>(null);
  protected readonly cambiando = signal<string | null>(null);
  protected destino: number | null = null;

  ngOnInit(): void {
    this.cargar();
    this.servicio.habitaciones().subscribe({
      next: (h) => this.habitaciones.set(h),
      error: () => this.habitaciones.set([]),
    });
  }

  protected cargar(): void {
    this.servicio.estadias(this.filtro).subscribe({
      next: (l) =>
        this.lista.set(
          this.filtro ? l : l.filter((r) => r.estado !== 'CANCELADA' && r.estado !== 'FINALIZADA'),
        ),
      error: () => {
        this.lista.set([]);
        this.error.set('No pudimos cargar las reservas.');
      },
    });
  }

  protected confirmar(r: Estadia): void {
    this.ejecutar(this.servicio.confirmar(r.codigo), `Reserva ${r.codigo} confirmada.`);
  }

  protected checkIn(r: Estadia): void {
    this.ejecutar(
      this.servicio.checkIn(r.codigo),
      `Check-in de ${r.huesped.nombre} en la habitación ${r.habitacion.numero}.`,
    );
  }

  protected checkOut(r: Estadia): void {
    this.error.set(null);
    this.servicio.checkOut(r.codigo).subscribe({
      next: (cuenta) => {
        this.cuenta.set(cuenta);
        this.aviso.set(
          `Check-out de ${r.codigo}. La habitación ${r.habitacion.numero} quedó en limpieza.`,
        );
        this.cargar();
      },
      error: (err: unknown) => this.error.set(mensaje(err, 'No pudimos hacer el check-out.')),
    });
  }

  protected abrirCambio(r: Estadia): void {
    this.cambiando.set(this.cambiando() === r.codigo ? null : r.codigo);
    this.destino = null;
  }

  protected opciones(r: Estadia): Habitacion[] {
    return this.habitaciones().filter(
      (h) => h.id !== r.habitacion.id && h.status !== 'EN_MANTENIMIENTO',
    );
  }

  protected cambiar(r: Estadia): void {
    if (!this.destino) return;
    this.ejecutar(
      this.servicio.cambiarHabitacion(r.codigo, Number(this.destino)),
      `Reserva ${r.codigo} movida de habitación.`,
    );
    this.cambiando.set(null);
  }

  protected descargar(codigo: string): void {
    this.servicio.cuentaPdf(codigo).subscribe({
      next: (pdf) => {
        const url = URL.createObjectURL(pdf);
        const a = document.createElement('a');
        a.href = url;
        a.download = `cuenta-${codigo}.pdf`;
        a.click();
        URL.revokeObjectURL(url);
      },
      error: () => this.error.set('No pudimos generar el PDF.'),
    });
  }

  private ejecutar(accion: Observable<unknown>, exito: string): void {
    this.error.set(null);
    this.aviso.set(null);
    accion.subscribe({
      next: () => {
        this.aviso.set(exito);
        this.cargar();
        this.servicio.habitaciones().subscribe({ next: (h) => this.habitaciones.set(h) });
      },
      error: (err: unknown) => this.error.set(mensaje(err, 'No se pudo completar la acción.')),
    });
  }
}
