import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RoomState, TeamId } from '../../models/game.models';

@Component({
  selector: 'bq-scoreboard',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (room(); as r) {
      <div class="scoreboard" role="region" aria-label="Marcador de la partida">
        <div
          class="score-team score-team--A"
          [class.is-leading]="leadingTeam() === 'A'"
          [class.is-mine]="myTeam() === 'A'"
          [style.--team-color]="r.teams.A.color || '#ffe14d'"
        >
          <span class="score-pts">{{ r.teams.A.score }}</span>
          <div class="score-team-info">
            <span class="score-team-name">{{ r.teams.A.name }}</span>
            @if (r.teams.A.streak >= 2) {
              <span class="score-streak">Racha ×{{ r.teams.A.streak }}</span>
            }
          </div>
        </div>

        <div class="round-stamp" [class.round-stamp--fin]="!r.round" aria-label="Ronda actual">
          @if (r.round; as round) {
            <span class="round-stamp-num">{{ round.index + 1 }}/{{ round.total }}</span>
          } @else {
            <span class="round-stamp-num">FIN</span>
          }
        </div>

        <div
          class="score-team score-team--B"
          [class.is-leading]="leadingTeam() === 'B'"
          [class.is-mine]="myTeam() === 'B'"
          [style.--team-color]="r.teams.B.color || '#ff6a55'"
        >
          <div class="score-team-info">
            <span class="score-team-name">{{ r.teams.B.name }}</span>
            @if (r.teams.B.streak >= 2) {
              <span class="score-streak">Racha ×{{ r.teams.B.streak }}</span>
            }
          </div>
          <span class="score-pts">{{ r.teams.B.score }}</span>
        </div>
      </div>
    }
  `
})
export class ScoreboardComponent {
  readonly room = input.required<RoomState>();

  readonly myTeam = computed<TeamId | null>(() => {
    const r = this.room();
    return r.players.find((p) => p.id === r.meId)?.team ?? null;
  });

  readonly leadingTeam = computed<TeamId | null>(() => {
    const r = this.room();
    if (r.teams.A.score === r.teams.B.score) return null;
    return r.teams.A.score > r.teams.B.score ? 'A' : 'B';
  });
}
