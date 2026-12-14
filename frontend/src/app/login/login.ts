import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../core/auth.service';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  /** ?volver=/ruta → a dónde regresar después de entrar (lo pone el guard). */
  readonly volver = input<string>();

  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });
  protected readonly enviando = signal(false);
  protected readonly error = signal<string | null>(null);

  protected entrar(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { email, password } = this.form.getRawValue();
    this.enviando.set(true);
    this.error.set(null);

    this.auth.login(email, password).subscribe({
      next: (sesion) => {
        this.enviando.set(false);
        void this.router.navigateByUrl(this.volver() ?? this.auth.inicioPorRol(sesion.rol));
      },
      error: (err: unknown) => {
        this.enviando.set(false);
        this.error.set(
          err instanceof HttpErrorResponse && err.status === 401
            ? 'Correo o contraseña incorrectos.'
            : 'No pudimos conectar con el servidor. Intenta de nuevo.',
        );
      },
    });
  }
}
