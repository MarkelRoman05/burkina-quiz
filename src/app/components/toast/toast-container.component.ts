import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService } from '../../services/toast.service';
import { IconComponent } from '../icon/icon.component';

@Component({
  selector: 'bq-toast-container',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="toast-region"
      role="region"
      aria-label="Notificaciones"
      aria-live="polite"
      [class.has-toasts]="toast.toasts().length > 0"
    >
      @for (t of toast.toasts(); track t.id) {
        <div
          class="toast-card"
          [class]="'toast-card toast-tone-' + t.tone"
          [class.is-closing]="t.closing"
          [class.is-paused]="t.paused"
          [style.--toast-duration.ms]="t.durationMs"
          (mouseenter)="toast.pause(t.id)"
          (mouseleave)="toast.resume(t.id)"
        >
          <span class="toast-badge" aria-hidden="true">
            <bq-icon [name]="t.icon" />
          </span>
          <p class="toast-body">
            @if (t.lead) {
              <strong class="toast-lead">{{ t.lead }}</strong>{{ ' ' }}
            }
            <span>{{ t.text }}</span>
          </p>
          <button
            type="button"
            class="toast-close"
            aria-label="Cerrar notificación"
            (click)="toast.dismiss(t.id)"
          >
            <bq-icon name="cross" />
          </button>
          <span class="toast-progress" aria-hidden="true"></span>
        </div>
      }
    </div>
  `
})
export class ToastContainerComponent {
  readonly toast = inject(ToastService);
}
