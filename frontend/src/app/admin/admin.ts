import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

/**
 * Contenedor de la administración. Cada pestaña es una ruta hija:
 *  - panel      → RF-07 ocupación, ingresos y reservas por estado
 *  - inventario → RF-04 tipos y habitaciones con estado operativo
 */
@Component({
  selector: 'app-admin',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <p class="etiqueta">Administración</p>
    <nav class="pestanas" aria-label="Secciones de administración">
      <a routerLink="panel" routerLinkActive="activa">Panel</a>
      <a routerLink="inventario" routerLinkActive="activa">Inventario</a>
    </nav>
    <router-outlet />
  `,
  styles: `
    .pestanas {
      display: flex;
      flex-wrap: wrap;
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
export class Admin {}
