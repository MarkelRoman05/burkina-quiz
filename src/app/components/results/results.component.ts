import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ConfirmService } from '../../services/confirm.service';
import { GameService } from '../../services/game.service';
import { SoundService } from '../../services/sound.service';
import { IconComponent } from '../icon/icon.component';
import { PlayersModalComponent } from '../players-modal/players-modal.component';
import { ScoreboardComponent } from '../scoreboard/scoreboard.component';

@Component({
  selector: 'bq-results',
  standalone: true,
  imports: [IconComponent, ScoreboardComponent, PlayersModalComponent],
  templateUrl: './results.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ResultsComponent {
  readonly game = inject(GameService);
  readonly sound = inject(SoundService);
  private readonly confirm = inject(ConfirmService);

  readonly confetti = Array.from({ length: 14 }, (_, i) => i);

  readonly winnerText = computed(() => {
    const r = this.game.room();
    const s = r?.summary;
    if (!r || !s) return '';
    return s.winner === 'tie' ? '¡Empate técnico!' : `¡Gana ${r.teams[s.winner].name}!`;
  });

  readonly accuracyA = computed(() => {
    const r = this.game.room();
    const total = r?.summary?.totalQuestions ?? 0;
    return total ? Math.round(((r?.teams.A.correctCount ?? 0) / total) * 100) : 0;
  });

  readonly accuracyB = computed(() => {
    const r = this.game.room();
    const total = r?.summary?.totalQuestions ?? 0;
    return total ? Math.round(((r?.teams.B.correctCount ?? 0) / total) * 100) : 0;
  });

  async leave(): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Salir de la sala',
      message: '¿Seguro que quieres abandonar esta sala?',
      okText: 'Salir'
    });
    if (ok) this.game.leaveRoom();
  }
}
