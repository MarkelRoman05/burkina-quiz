import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RoomState } from '../../models/game.models';

@Component({
  selector: 'bq-scoreboard',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (room(); as r) {
      <div class="scoreboard">
        <div class="score-team score-team--A" [style.--team-color]="r.teams.A.color || '#ffe14d'">
          <span class="score-team-name">{{ r.teams.A.name }}</span>
          <span class="score-pts">{{ r.teams.A.score }}</span>
          @if (r.teams.A.streak >= 2) {
            <span class="score-streak">Racha x{{ r.teams.A.streak }}</span>
          }
        </div>
        <div class="round-badge">
          Ronda: {{ r.round ? (r.round.index + 1) + '/' + r.round.total : 'FIN' }}
        </div>
        <div class="score-team score-team--B" [style.--team-color]="r.teams.B.color || '#ff6a55'">
          <span class="score-team-name">{{ r.teams.B.name }}</span>
          <span class="score-pts">{{ r.teams.B.score }}</span>
          @if (r.teams.B.streak >= 2) {
            <span class="score-streak">Racha x{{ r.teams.B.streak }}</span>
          }
        </div>
      </div>
    }
  `
})
export class ScoreboardComponent {
  readonly room = input.required<RoomState>();
}
