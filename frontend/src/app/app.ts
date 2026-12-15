import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from './core/auth.service';
import { SIN_DATOS, VersionService, commitCorto } from './core/version.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly versiones = inject(VersionService);

  protected readonly versionFront = toSignal(this.versiones.frontend(), {
    initialValue: SIN_DATOS,
  });
  protected readonly versionApi = toSignal(this.versiones.backend(), { initialValue: SIN_DATOS });
  protected readonly commitCorto = commitCorto;

  protected salir(): void {
    this.auth.logout();
    void this.router.navigate(['/catalogo']);
  }
}
