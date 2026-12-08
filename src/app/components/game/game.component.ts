import { ChangeDetectionStrategy, Component, DestroyRef, HostListener, computed, effect, inject, signal, untracked } from '@angular/core';
import { ConfirmService } from '../../services/confirm.service';
import { GameService } from '../../services/game.service';
import { SoundService } from '../../services/sound.service';
import { IconComponent } from '../icon/icon.component';
import { PlayersModalComponent } from '../players-modal/players-modal.component';
import { ScoreboardComponent } from '../scoreboard/scoreboard.component';

@Component({
  selector: 'bq-game',
  standalone: true,
  imports: [IconComponent, ScoreboardComponent, PlayersModalComponent],
  templateUrl: './game.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class GameComponent {
  readonly game = inject(GameService);
  readonly sound = inject(SoundService);
  private readonly confirm = inject(ConfirmService);
  private readonly destroyRef = inject(DestroyRef);

  readonly letters = ['A', 'B', 'C', 'D'];
  readonly secondsLeft = signal(0);
  readonly timerRatio = signal(1);
  readonly urgent = signal(false);

  private readonly activeRoundTimer = computed(() => {
    const room = this.game.room();
    const round = room?.round;
    if (!room || !round) return null;
    return {
      key: `${round.index}:${round.startedAt}:${round.endsAt}:${round.timePerQuestion}`,
      endsAt: round.endsAt,
      timePerQuestion: round.timePerQuestion,
      serverNow: room.serverNow || Date.now()
    };
  });

  private rafId: number | null = null;
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private lastTickSecond = -1;
  private lastRoundKey = '';

  constructor() {
    effect((onCleanup) => {
      const timer = this.activeRoundTimer();
      this.stopLoop();
      if (!timer) {
        untracked(() => {
          this.lastRoundKey = '';
          this.lastTickSecond = -1;
          this.secondsLeft.set(0);
          this.timerRatio.set(0);
          this.urgent.set(false);
        });
        return;
      }

      if (timer.key !== this.lastRoundKey) {
        this.lastRoundKey = timer.key;
        this.lastTickSecond = -1;
      }

      const totalMs = Math.max(1, timer.timePerQuestion * 1000);
      const remainingAtReceiptMs = Math.max(0, timer.endsAt - timer.serverNow);
      const deadlineMono = performance.now() + remainingAtReceiptMs;

      const update = (): number => {
        const leftMs = Math.max(0, deadlineMono - performance.now());
        const secs = Math.ceil(leftMs / 1000);
        this.secondsLeft.set(secs);
        this.timerRatio.set(Math.max(0, Math.min(1, leftMs / totalMs)));
        this.urgent.set(leftMs <= 5000);
        if (secs <= 5 && secs >= 1 && secs !== this.lastTickSecond) {
          this.lastTickSecond = secs;
          this.sound.playTick();
        }
        return leftMs;
      };

      const rafTick = () => {
        const leftMs = update();
        if (leftMs > 0) {
          this.rafId = requestAnimationFrame(rafTick);
        } else {
          this.stopLoop();
        }
      };

      untracked(() => {
        const initialLeft = update();
        if (initialLeft > 0) {
          this.rafId = requestAnimationFrame(rafTick);
          this.intervalId = setInterval(() => {
            if (update() <= 0) {
              this.stopLoop();
            }
          }, 200);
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

  @HostListener('window:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (document.querySelector('dialog[open]')) return;
    const tag = (event.target as HTMLElement | null)?.tagName;
    if (tag && ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
    const key = event.key.toUpperCase();
    const map: Record<string, number> = { '1': 0, A: 0, '2': 1, B: 1, '3': 2, C: 2, '4': 3, D: 3 };
    if (!(key in map)) return;
    const idx = map[key];
    if (this.isEliminated(idx)) return;
    this.game.answer(idx);
  }

  isEliminated(idx: number): boolean {
    return this.game.room()?.lifelines?.eliminatedOptions.includes(idx) ?? false;
  }

  teamVoteCount(idx: number): number {
    return this.game.room()?.teamVotes?.[idx] ?? 0;
  }

  difficultyLabel(diff?: string): string {
    if (diff === 'facil') return 'Fácil';
    if (diff === 'dificil') return 'Difícil';
    return 'Media';
  }

  async backToLobby(): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Volver al lobby',
      message: 'Se terminará la partida actual para todos y volveréis a la sala de espera.',
      okText: 'Volver al lobby'
    });
    if (ok) this.game.backToLobby();
  }

  async leave(): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Salir de la sala',
      message: '¿Seguro que quieres abandonar la partida en curso?',
      okText: 'Salir'
    });
    if (ok) this.game.leaveRoom();
  }
}
