import { ChangeDetectionStrategy, Component, ElementRef, effect, inject, viewChild } from '@angular/core';
import { ConfirmService } from '../../services/confirm.service';

@Component({
  selector: 'bq-confirm',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog
      #dlg
      class="bq-dialog confirm-modal"
      aria-labelledby="confirm-title"
      (cancel)="onCancel($event)"
    >
      @if (confirm.current(); as opts) {
        <h1 id="confirm-title" class="dialog-title">{{ opts.title }}</h1>
        <p class="hint hint--left">{{ opts.message }}</p>
        <div class="confirm-actions">
          <button type="button" class="btn ghost" autofocus (click)="choose(false)">
            {{ opts.cancelText }}
          </button>
          <button type="button" class="btn secondary" (click)="choose(true)">
            {{ opts.okText }}
          </button>
        </div>
      }
    </dialog>
  `
})
export class ConfirmComponent {
  readonly confirm = inject(ConfirmService);
  private readonly dlgRef = viewChild<ElementRef<HTMLDialogElement>>('dlg');

  constructor() {
    effect(() => {
      const opts = this.confirm.current();
      const dlg = this.dlgRef()?.nativeElement;
      if (!dlg) return;
      if (opts && !dlg.open) {
        dlg.showModal();
      } else if (!opts && dlg.open) {
        dlg.close();
      }
    });
  }

  onCancel(event: Event): void {
    event.preventDefault();
    this.choose(false);
  }

  choose(value: boolean): void {
    const dlg = this.dlgRef()?.nativeElement;
    if (dlg?.open) dlg.close();
    this.confirm.resolve(value);
  }
}
