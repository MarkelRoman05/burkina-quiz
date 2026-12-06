import { Injectable, signal } from '@angular/core';
import { ConfirmOptions } from '../models/game.models';

@Injectable({ providedIn: 'root' })
export class ConfirmService {
  readonly current = signal<ConfirmOptions | null>(null);
  private resolver: ((value: boolean) => void) | null = null;

  ask(options: ConfirmOptions): Promise<boolean> {
    if (this.resolver) {
      this.resolver(false);
    }
    this.current.set({
      title: options.title,
      message: options.message,
      okText: options.okText ?? 'Confirmar',
      cancelText: options.cancelText ?? 'Cancelar'
    });
    return new Promise<boolean>((resolve) => {
      this.resolver = resolve;
    });
  }

  resolve(confirmed: boolean): void {
    const fn = this.resolver;
    this.resolver = null;
    this.current.set(null);
    if (fn) fn(confirmed);
  }
}
