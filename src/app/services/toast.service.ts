import { Injectable, signal } from '@angular/core';
import { IconName, ToastItem, ToastTone } from '../models/game.models';

interface ToastTimer {
  handle: ReturnType<typeof setTimeout> | null;
  remainingMs: number;
  startedAt: number;
}

const TONE_ICONS: Record<ToastTone, IconName> = {
  info: 'info',
  success: 'check',
  warning: 'alert',
  error: 'alert'
};

@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly toasts = signal<ToastItem[]>([]);
  private nextId = 1;
  private readonly timers = new Map<number, ToastTimer>();

  notify(
    text: string,
    opts: { tone?: ToastTone; lead?: string; icon?: IconName; durationMs?: number } = {}
  ): void {
    const tone: ToastTone = opts.tone ?? 'info';
    const durationMs = opts.durationMs ?? (tone === 'error' ? 4200 : 3200);
    const id = this.nextId++;

    const item: ToastItem = {
      id,
      text,
      lead: opts.lead,
      tone,
      icon: opts.icon ?? TONE_ICONS[tone],
      durationMs,
      closing: false,
      paused: false
    };

    this.toasts.update((list) => [...list.slice(-2), item]);
    this.startTimer(id, durationMs);
  }

  pause(id: number): void {
    const entry = this.timers.get(id);
    if (!entry || !entry.handle) return;
    clearTimeout(entry.handle);
    entry.handle = null;
    entry.remainingMs = Math.max(400, entry.remainingMs - (Date.now() - entry.startedAt));
    this.toasts.update((list) => list.map((t) => (t.id === id ? { ...t, paused: true } : t)));
  }

  resume(id: number): void {
    const entry = this.timers.get(id);
    if (!entry || entry.handle) return;
    this.toasts.update((list) => list.map((t) => (t.id === id ? { ...t, paused: false } : t)));
    this.startTimer(id, entry.remainingMs);
  }

  dismiss(id: number): void {
    const entry = this.timers.get(id);
    if (entry?.handle) clearTimeout(entry.handle);
    this.timers.delete(id);

    this.toasts.update((list) => list.map((t) => (t.id === id ? { ...t, closing: true } : t)));
    setTimeout(() => {
      this.toasts.update((list) => list.filter((t) => t.id !== id));
    }, 220);
  }

  private startTimer(id: number, ms: number): void {
    const handle = setTimeout(() => this.dismiss(id), ms);
    this.timers.set(id, { handle, remainingMs: ms, startedAt: Date.now() });
  }
}
