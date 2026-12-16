import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../core/auth.service';
import { Alerta, Consumo, DotacionService, Existencia } from './dotacion.service';
import { Estadia, Habitacion, RecepcionService } from './recepcion.service';

const CATEGORIAS: Record<Existencia['category'], string> = {
  TOALLAS: 'Toallas',
  KITS: 'Kits',
  MINIBAR: 'Minibar',
};

/** RF-05 Dotación: existencias por habitación, consumos del minibar y alerta de existencias bajas. */
@Component({
  selector: 'app-dotacion',
  imports: [FormsModule, CurrencyPipe, DatePipe],
  templateUrl: './dotacion.html',
  styleUrl: './dotacion.css',
})
export class Dotacion implements OnInit {
  private readonly dotacion = inject(DotacionService);
  private readonly recepcion = inject(RecepcionService);
  private readonly auth = inject(AuthService);

  protected readonly categorias = CATEGORIAS;
  protected readonly esAdmin = computed(() => this.auth.tieneRol('ADMINISTRADOR'));

  protected readonly habitaciones = signal<Habitacion[]>([]);
  protected readonly alertas = signal<Alerta[]>([]);
  protected readonly existencias = signal<Existencia[] | null>(null);
  protected readonly consumos = signal<{ items: Consumo[]; total: number } | null>(null);
  protected readonly estadia = signal<Estadia | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);

  protected habitacionId: number | null = null;
  /** Cantidad escrita en cada fila, por item_id. */
  protected cantidades: Record<number, number> = {};

  ngOnInit(): void {
    this.recepcion.habitaciones().subscribe({
      next: (h) => this.habitaciones.set(h),
      error: () => this.error.set('No pudimos cargar las habitaciones.'),
    });
    this.cargarAlertas();
  }

  protected elegir(): void {
    this.aviso.set(null);
    this.error.set(null);
    this.cantidades = {};
    if (!this.habitacionId) return;
    const id = Number(this.habitacionId);
    this.dotacion.existencias(id).subscribe({
      next: (e) => this.existencias.set(e),
      error: () => this.error.set('No pudimos cargar las existencias.'),
    });
    this.dotacion.consumos(id).subscribe({
      next: (c) => this.consumos.set(c),
      error: () => this.consumos.set(null),
    });
    // El consumo se carga a la cuenta del huésped alojado en esa habitación.
    this.recepcion.estadias('EN_CURSO').subscribe({
      next: (l) => this.estadia.set(l.find((r) => r.habitacion.id === id) ?? null),
      error: () => this.estadia.set(null),
    });
  }

  protected baja(e: Existencia): boolean {
    return e.quantity <= e.min_quantity;
  }

  /** Recepción solo registra consumos del minibar; el administrador además fija existencias. */
  protected tieneAccion(e: Existencia): boolean {
    return e.category === 'MINIBAR' || this.esAdmin();
  }

  protected consumir(e: Existencia): void {
    const cantidad = Number(this.cantidades[e.item_id] || 1);
    if (!Number.isInteger(cantidad) || cantidad < 1) {
      this.aviso.set(null);
      this.error.set('La cantidad consumida debe ser un número entero de 1 o más.');
      return;
    }
    if (cantidad > e.quantity) {
      this.aviso.set(null);
      this.error.set(
        e.quantity === 0
          ? `No queda ${e.name} en el minibar. El administrador debe reponerlo.`
          : `Solo quedan ${e.quantity} de ${e.name}; no se pueden registrar ${cantidad}.`,
      );
      return;
    }
    const estadia = this.estadia();
    this.ejecutar(
      this.dotacion.consumir(Number(this.habitacionId), e.item_id, cantidad, estadia?.id ?? null),
      estadia
        ? `${cantidad} × ${e.name} cargado a la reserva ${estadia.codigo}.`
        : `${cantidad} × ${e.name} registrado (sin huésped alojado).`,
    );
  }

  protected reponer(e: Existencia): void {
    const cantidad = Number(this.cantidades[e.item_id]);
    if (!Number.isInteger(cantidad) || cantidad < 0) {
      this.aviso.set(null);
      this.error.set('Escribe la cantidad total que queda en la habitación.');
      return;
    }
    this.ejecutar(
      this.dotacion.reponer(Number(this.habitacionId), e.item_id, cantidad),
      `${e.name}: ahora hay ${cantidad}.`,
    );
  }

  private cargarAlertas(): void {
    this.dotacion.bajas().subscribe({
      next: (a) => this.alertas.set(a),
      error: () => this.alertas.set([]),
    });
  }

  private ejecutar(accion: ReturnType<DotacionService['reponer']>, exito: string): void {
    this.error.set(null);
    this.aviso.set(null);
    accion.subscribe({
      next: () => {
        this.elegir();
        this.aviso.set(exito);
        this.cargarAlertas();
      },
      error: (err: unknown) => {
        const m =
          err instanceof HttpErrorResponse && err.status >= 400 && err.status < 500
            ? (err.error as { message?: string } | null)?.message
            : undefined;
        this.error.set(m ?? 'No se pudo completar la acción.');
      },
    });
  }
}
