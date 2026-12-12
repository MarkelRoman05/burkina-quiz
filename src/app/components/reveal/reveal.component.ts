import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { TeamRevealOutcome } from '../../models/game.models';
import { ConfirmService } from '../../services/confirm.service';
import { GameService } from '../../services/game.service';
import { SoundService } from '../../services/sound.service';
import { IconComponent } from '../icon/icon.component';
import { PlayersModalComponent } from '../players-modal/players-modal.component';
import { ScoreboardComponent } from '../scoreboard/scoreboard.component';

@Component({
  selector: 'bq-reveal',
  standalone: true,
  imports: [IconComponent, ScoreboardComponent, PlayersModalComponent],
  templateUrl: './reveal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RevealComponent {
  readonly game = inject(GameService);
  readonly sound = inject(SoundService);
  private readonly confirm = inject(ConfirmService);
  private readonly destroyRef = inject(DestroyRef);

  readonly myTeam = computed(() => {
    const r = this.game.room();
    return r?.players.find((p) => p.id === r.meId)?.team ?? null;
  });

  readonly letters = ['A', 'B', 'C', 'D'];
  readonly autoSecondsLeft = signal<number | null>(null);
  private rafId: number | null = null;

  constructor() {
    effect(() => {
      const endsAt = this.game.room()?.revealEndsAt ?? null;
      this.stopLoop();
      if (!endsAt) {
        this.autoSecondsLeft.set(null);
        return;
      }
      const tick = () => {
        const left = Math.max(0, Math.ceil((endsAt - (Date.now() + this.game.clockOffsetMs())) / 1000));
        this.autoSecondsLeft.set(left);
        if (left > 0) {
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

  choiceLabel(outcome: TeamRevealOutcome): string {
    return outcome.choice === null ? 'Sin respuesta' : `Opción ${this.letters[outcome.choice]}`;
  }

  difficultyLabel(diff?: string): string {
    if (diff === 'facil') return 'Fácil';
    if (diff === 'dificil') return 'Difícil';
    return 'Media';
  }

  bonusText(outcome: TeamRevealOutcome): string {
    const parts: string[] = [];
    if (outcome.speedBonus > 0) parts.push(`+${outcome.speedBonus} velocidad`);
    if (outcome.streakBonus > 0) parts.push(`+${outcome.streakBonus} racha`);
    return parts.join(' · ');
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
