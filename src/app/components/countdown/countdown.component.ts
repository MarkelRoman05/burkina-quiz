import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { GameService } from '../../services/game.service';
import { SoundService } from '../../services/sound.service';

@Component({
  selector: 'bq-countdown',
  standalone: true,
  template: `
    @if (game.room(); as r) {
      <section class="countdown-stage" role="status" aria-live="assertive">
        <span class="eyebrow">La partida empieza en</span>
        <div class="countdown-ring">
          @for (n of [count()]; track n) {
            <span class="countdown-number">{{ n }}</span>
          }
        </div>
        <p class="countdown-meta">
          @if (r.countdownTotal) {
            {{ r.countdownTotal }} {{ r.countdownTotal === 1 ? 'pregunta' : 'preguntas' }} · ¡Atentos!
          } @else {
            ¡Preparados!
          }
        </p>
      </section>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CountdownComponent {
  readonly game = inject(GameService);
  private readonly sound = inject(SoundService);
  private readonly destroyRef = inject(DestroyRef);

  readonly count = signal(3);

  private readonly activeCountdown = computed(() => {
    const r = this.game.room();
    if (!r || r.phase !== 'countdown' || !r.countdownEndsAt) return null;
    return {
      endsAt: r.countdownEndsAt,
      serverNow: r.serverNow || Date.now()
    };
  });

  private rafId: number | null = null;
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private lastTick = -1;

  constructor() {
    effect((onCleanup) => {
      const target = this.activeCountdown();
      this.stopLoop();
      if (!target) return;

      const remainingAtReceiptMs = Math.max(0, target.endsAt - target.serverNow);
      const deadlineMono = performance.now() + remainingAtReceiptMs;

      const update = (): number => {
        const leftMs = Math.max(0, deadlineMono - performance.now());
        const step = Math.max(1, Math.min(3, Math.ceil(leftMs / 1000)));
        if (leftMs > 0 && step !== this.lastTick) {
          this.lastTick = step;
          this.count.set(step);
          this.sound.playCountdownTick(step);
        }
        return leftMs;
      };

      const rafTick = () => {
        if (update() > 0) {
          this.rafId = requestAnimationFrame(rafTick);
        } else {
          this.stopLoop();
        }
      };

      untracked(() => {
        this.lastTick = -1;
        if (update() > 0) {
          this.rafId = requestAnimationFrame(rafTick);
          this.intervalId = setInterval(() => {
            if (update() <= 0) {
              this.stopLoop();
            }
          }, 150);
        }
      });

      onCleanup(() => this.stopLoop());
    });

    this.destroyRef.onDestroy(() => this.stopLoop());
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }
}
