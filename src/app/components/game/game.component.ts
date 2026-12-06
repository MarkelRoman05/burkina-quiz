import { ChangeDetectionStrategy, Component, DestroyRef, HostListener, computed, effect, inject, signal } from '@angular/core';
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
  readonly timerPercent = signal(100);
  readonly urgent = signal(false);

  private readonly activeRoundTimer = computed(() => {
    const round = this.game.room()?.round;
    if (!round) return null;
    return `${round.index}:${round.startedAt}:${round.endsAt}:${round.timePerQuestion}`;
  });

  private rafId: number | null = null;
  private lastTickSecond = -1;
  private lastRoundKey = '';

  constructor() {
    effect(() => {
      const key = this.activeRoundTimer();
      const round = this.game.room()?.round;
      this.stopLoop();
      if (!key || !round) {
        this.lastRoundKey = '';
        this.lastTickSecond = -1;
        return;
      }
      if (key !== this.lastRoundKey) {
        this.lastRoundKey = key;
        this.lastTickSecond = -1;
      }

      const totalMs = round.timePerQuestion * 1000;
      const tick = () => {
        const nowServer = Date.now() + this.game.clockOffsetMs();
        const leftMs = Math.max(0, round.endsAt - nowServer);
        const secs = Math.ceil(leftMs / 1000);
        this.secondsLeft.set(secs);
        this.timerPercent.set(Math.max(0, Math.min(100, (leftMs / totalMs) * 100)));
        this.urgent.set(leftMs <= 5000);
        if (secs <= 5 && secs >= 1 && secs !== this.lastTickSecond) {
          this.lastTickSecond = secs;
          this.sound.playTick();
        }
        if (leftMs > 0) {
          this.rafId = requestAnimationFrame(tick);
        }
      };
      tick();
    });

    this.destroyRef.onDestroy(() => this.stopLoop());
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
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
