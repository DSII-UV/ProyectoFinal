import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { hoyLocal } from '../catalogo/catalogo';
import { ExistenciaBaja, Panel as DatosPanel, PanelService } from './panel.service';

const ESTADOS: [string, string][] = [
  ['PENDIENTE', 'Pendientes'],
  ['CONFIRMADA', 'Confirmadas'],
  ['EN_CURSO', 'En curso'],
  ['FINALIZADA', 'Finalizadas'],
  ['CANCELADA', 'Canceladas'],
];
const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

/** RF-07 Panel administrativo: ocupación diaria, ingresos por mes y reservas por estado. */
@Component({
  selector: 'app-panel',
  imports: [FormsModule, CurrencyPipe, DecimalPipe],
  templateUrl: './panel.html',
  styleUrl: './panel.css',
})
export class Panel implements OnInit {
  private readonly servicio = inject(PanelService);

  protected mes = hoyLocal().slice(0, 7);
  protected readonly datos = signal<DatosPanel | null>(null);
  protected readonly bajas = signal<ExistenciaBaja[]>([]);
  protected readonly error = signal<string | null>(null);

  protected readonly estados = computed(() => {
    const d = this.datos();
    if (!d) return [];
    const total = Object.values(d.reservasPorEstado).reduce((a, b) => a + b, 0);
    return ESTADOS.map(([clave, nombre]) => {
      const n = d.reservasPorEstado[clave] ?? 0;
      return { clave, nombre, n, porcentaje: total ? (n / total) * 100 : 0 };
    });
  });

  protected readonly ingresos = computed(() => {
    const d = this.datos();
    if (!d) return [];
    const max = Math.max(1, ...d.ingresosPorMes.map((m) => m.total));
    return d.ingresosPorMes.map((m) => ({
      ...m,
      nombre: MESES[Number(m.mes.slice(5, 7)) - 1],
      alto: (m.total / max) * 100,
    }));
  });

  protected readonly totalAnio = computed(() =>
    (this.datos()?.ingresosPorMes ?? []).reduce((s, m) => s + m.total, 0),
  );

  ngOnInit(): void {
    this.cargar();
    this.servicio.existenciasBajas().subscribe({
      next: (b) => this.bajas.set(b),
      error: () => this.bajas.set([]),
    });
  }

  protected cargar(): void {
    if (!/^\d{4}-\d{2}$/.test(this.mes)) return;
    this.error.set(null);
    this.servicio.panel(this.mes).subscribe({
      next: (d) => this.datos.set(d),
      error: () => this.error.set('No pudimos cargar el panel.'),
    });
  }

  protected dia(fecha: string): string {
    return String(Number(fecha.slice(8, 10)));
  }
}
