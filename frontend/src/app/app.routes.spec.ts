import { routes } from './app.routes';

describe('rutas', () => {
  it('recepción tiene calendario y disponibles, y por defecto va al calendario', () => {
    const recepcion = routes.find((r) => r.path === 'recepcion')!;
    expect(recepcion.canActivate?.length).toBe(1);
    const hijas = recepcion.children!.map((r) => r.path);
    expect(hijas).toEqual(['', 'calendario', 'disponibles', 'estadias', 'dotacion']);
    expect(recepcion.children![0].redirectTo).toBe('calendario');
  });

  it('administración tiene panel e inventario, y por defecto va al panel', () => {
    const admin = routes.find((r) => r.path === 'admin')!;
    expect(admin.children!.map((r) => r.path)).toEqual(['', 'panel', 'inventario']);
    expect(admin.children![0].redirectTo).toBe('panel');
  });

  it('todas las pantallas cargan su componente', async () => {
    const conComponente = routes
      .flatMap((r) => [r, ...(r.children ?? [])])
      .filter((r) => r.loadComponent);
    for (const ruta of conComponente) {
      expect(await ruta.loadComponent!()).toBeTruthy();
    }
  });
});
