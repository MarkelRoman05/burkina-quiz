import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { GameService } from '../../services/game.service';
import { IconComponent } from '../icon/icon.component';

@Component({
  selector: 'bq-transition',
  standalone: true,
  imports: [IconComponent],
  template: `
    @if (game.room()?.transition; as tr) {
      <section class="transition-stage" role="status" aria-live="polite">
        <div class="transition-card">
          <span class="transition-eyebrow">
            @if (tr.kind === 'results') {
              Fin de la partida
            } @else {
              Siguiente ronda
            }
          </span>

          <h2 class="transition-title">
            @if (tr.kind === 'results') {
              <bq-icon name="trophy" />
              <span>Resultados</span>
            } @else {
              <span>Pregunta {{ tr.nextNumber }}</span>
              <small>de {{ tr.total }}</small>
            }
          </h2>

          <div class="transition-bar" aria-hidden="true">
            <i [style.animation-duration]="tr.durationMs + 'ms'"></i>
          </div>

          <p class="transition-meta">
            @if (tr.kind === 'results') {
              {{ tr.by }} muestra la clasificación final…
            } @else {
              {{ tr.by }} ha pasado a la siguiente…
            }
          </p>
        </div>
      </section>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TransitionComponent {
  readonly game = inject(GameService);
}
