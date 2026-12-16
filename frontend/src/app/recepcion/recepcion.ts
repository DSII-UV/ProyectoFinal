import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

/**
 * Contenedor de la recepción. Cada pestaña es una ruta hija:
 *  - calendario  → RF-02 calendario mensual de ocupación
 *  - disponibles → RF-02 habitaciones libres por rango de fechas
 *  (RF-06 agregará aquí check-in, check-out y cuenta en PDF)
 */
@Component({
  selector: 'app-recepcion',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <p class="etiqueta">Recepción</p>
    <nav class="pestanas" aria-label="Secciones de recepción">
      <a routerLink="calendario" routerLinkActive="activa">Calendario de ocupación</a>
      <a routerLink="disponibles" routerLinkActive="activa">Habitaciones libres</a>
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
    .pestanas a.activa {
      border-color: var(--terracota);
      color: var(--texto);
    }
  `,
})
export class Recepcion {}
