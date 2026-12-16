import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

/**
 * Contenedor de la recepción. Cada pestaña es una ruta hija:
 *  - calendario  → RF-02 calendario mensual de ocupación
 *  - disponibles → RF-02 habitaciones libres por rango de fechas
 *  - estadias    → RF-06 check-in, check-out, cambio de habitación y cuenta en PDF
 *  - dotacion    → RF-05 existencias, consumos del minibar y alerta de existencias bajas
 */
@Component({
  selector: 'app-recepcion',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <p class="etiqueta">Recepción</p>
    <nav class="pestanas" aria-label="Secciones de recepción">
      <a routerLink="calendario" routerLinkActive="activa">Calendario de ocupación</a>
      <a routerLink="disponibles" routerLinkActive="activa">Habitaciones libres</a>
      <a routerLink="estadias" routerLinkActive="activa">Check-in y check-out</a>
      <a routerLink="dotacion" routerLinkActive="activa">Dotación y minibar</a>
    </nav>
    <router-outlet />
  `,
  styles: `
    .pestanas {
      display: flex;
      gap: 0.25rem;
      margin: 0.5rem 0 1.5rem;
      border-bottom: 1px solid var(--borde);
    }
    .pestanas a {
      padding: 0.6rem 1rem;
      border-bottom: 3px solid transparent;
      color: var(--texto-suave);
      font-weight: 500;
      text-decoration: none;
    }
    .pestanas {
      flex-wrap: wrap;
    }
    .pestanas a.activa {
      border-color: var(--terracota);
      color: var(--texto);
    }
  `,
})
export class Recepcion {}
