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
    // RF-02 Calendario y RF-06 Recepción (Persona 3)
    path: 'recepcion',
    title: 'Recepción · Hotel Bahía',
    canActivate: [rolGuard('RECEPCIONISTA', 'ADMINISTRADOR')],
    data: { titulo: 'Recepción', rf: 'RF-02 · RF-06' },
    loadComponent: () => import('./shared/en-construccion').then((m) => m.EnConstruccion),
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
