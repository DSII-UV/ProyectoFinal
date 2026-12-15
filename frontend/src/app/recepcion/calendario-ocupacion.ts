import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { hoyLocal } from '../catalogo/catalogo';
import { Calendario, DisponibilidadService, EstadoDia, moverMes } from './disponibilidad.service';

const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];
const INICIAL_DIA = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];

export const ETIQUETAS: Record<EstadoDia, string> = {
  LIBRE: 'Libre',
  RESERVADA: 'Reservada',
  OCUPADA: 'Ocupada',
  MANTENIMIENTO: 'Mantenimiento',
};

/** 'diciembre de 2026' a partir de '2026-12'. */
export function nombreMes(mes: string): string {
  const [anio, m] = mes.split('-').map(Number);
  return `${MESES[m - 1]} de ${anio}`;
}

/** Inicial del día de la semana de una fecha AAAA-MM-DD. */
export function inicialDia(fecha: string): string {
  return INICIAL_DIA[new Date(`${fecha}T00:00:00Z`).getUTCDay()];
}

@Component({
  selector: 'app-calendario-ocupacion',
  templateUrl: './calendario-ocupacion.html',
  styleUrl: './calendario-ocupacion.css',
})
export class CalendarioOcupacion implements OnInit {
  private readonly disponibilidad = inject(DisponibilidadService);

  protected readonly hoy = hoyLocal();
  protected readonly mes = signal(this.hoy.slice(0, 7));
  protected readonly calendario = signal<Calendario | null>(null);
  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);

  protected readonly titulo = computed(() => nombreMes(this.mes()));
  protected readonly etiquetas = ETIQUETAS;
  protected readonly estados = Object.keys(ETIQUETAS) as EstadoDia[];
  protected readonly inicialDia = inicialDia;

  /** Resumen del día de hoy (solo si el mes mostrado es el actual). */
  protected readonly resumenHoy = computed(() => {
    const cal = this.calendario();
    return cal?.ocupacion.find((o) => o.fecha === this.hoy) ?? null;
  });

  ngOnInit(): void {
    this.cargar();
  }

  protected cambiarMes(delta: number): void {
    this.mes.update((m) => moverMes(m, delta));
    this.cargar();
  }

  protected irAHoy(): void {
    this.mes.set(this.hoy.slice(0, 7));
    this.cargar();
  }

  protected descripcion(numero: string, fecha: string, estado: EstadoDia): string {
    return `Habitación ${numero}, ${Number(fecha.slice(8))} de ${MESES[Number(fecha.slice(5, 7)) - 1]}: ${ETIQUETAS[estado]}`;
  }

  private cargar(): void {
    this.cargando.set(true);
    this.error.set(null);
    this.disponibilidad.calendario(this.mes()).subscribe({
      next: (cal) => {
        this.calendario.set(cal);
        this.cargando.set(false);
      },
      error: (err: unknown) => {
        this.cargando.set(false);
        this.calendario.set(null);
        this.error.set(
          err instanceof HttpErrorResponse && err.status === 403
            ? 'Solo recepción y administración pueden ver el calendario.'
            : 'No pudimos cargar el calendario. Intenta de nuevo.',
        );
      },
    });
  }
}
