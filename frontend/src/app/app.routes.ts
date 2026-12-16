import { Routes } from '@angular/router';
import { rolGuard } from './core/auth.guard';

/**
 * Rutas de la aplicación. Cada integrante reemplaza el componente
 * EnConstruccion de su ruta cuando termine su RF.
 */
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'catalogo' },
  {
    path: 'catalogo',
    title: 'Catálogo · Hotel Bahía',
    loadComponent: () => import('./catalogo/catalogo').then((m) => m.Catalogo),
  },
  {
    path: 'login',
    title: 'Iniciar sesión · Hotel Bahía',
    loadComponent: () => import('./login/login').then((m) => m.Login),
  },
  {
    // RF-03 Reservas (Persona 1)
    path: 'reservas',
    title: 'Reservas · Hotel Bahía',
    canActivate: [rolGuard()],
    data: { titulo: 'Reservas', rf: 'RF-03' },
    loadComponent: () => import('./shared/en-construccion').then((m) => m.EnConstruccion),
  },
  {
    // RF-02 Calendario y disponibilidad (Persona 3). RF-06 agrega estadías.
    path: 'recepcion',
    title: 'Recepción · Hotel Bahía',
    canActivate: [rolGuard('RECEPCIONISTA', 'ADMINISTRADOR')],
    loadComponent: () => import('./recepcion/recepcion').then((m) => m.Recepcion),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'calendario' },
      {
        path: 'calendario',
        title: 'Calendario · Recepción · Hotel Bahía',
        loadComponent: () =>
          import('./recepcion/calendario-ocupacion').then((m) => m.CalendarioOcupacion),
      },
      {
        path: 'disponibles',
        title: 'Habitaciones libres · Recepción · Hotel Bahía',
        loadComponent: () =>
          import('./recepcion/habitaciones-libres').then((m) => m.HabitacionesLibres),
      },
      {
        // RF-06 Recepción: check-in, check-out, cambio de habitación y cuenta en PDF
        path: 'estadias',
        title: 'Check-in y check-out · Recepción · Hotel Bahía',
        loadComponent: () => import('./recepcion/estadias').then((m) => m.Estadias),
      },
    ],
  },
  {
    // RF-04, RF-05 y RF-07 (Persona 2)
    path: 'admin',
    title: 'Administración · Hotel Bahía',
    canActivate: [rolGuard('ADMINISTRADOR')],
    data: { titulo: 'Administración', rf: 'RF-04 · RF-05 · RF-07' },
    loadComponent: () => import('./shared/en-construccion').then((m) => m.EnConstruccion),
  },
  { path: '**', redirectTo: 'catalogo' },
];
