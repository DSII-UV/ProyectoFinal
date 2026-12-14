import { Component, input } from '@angular/core';

/** Pantalla temporal para las rutas cuyo RF todavía no está listo. */
@Component({
  selector: 'app-en-construccion',
  template: `
    <section class="tarjeta en-construccion">
      <p class="etiqueta">{{ rf() }}</p>
      <h2>{{ titulo() }}</h2>
      <p>Esta sección está en construcción.</p>
    </section>
  `,
  styles: `
    .en-construccion {
      max-width: 32rem;
      margin: 3rem auto;
      text-align: center;
    }
  `,
})
export class EnConstruccion {
  // Llegan desde data de la ruta gracias a withComponentInputBinding().
  readonly titulo = input('Sección');
  readonly rf = input('');
}
