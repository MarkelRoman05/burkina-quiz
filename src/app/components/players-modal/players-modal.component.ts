import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, viewChild } from '@angular/core';
import { PlayerState } from '../../models/game.models';
import { ConfirmService } from '../../services/confirm.service';
import { GameService } from '../../services/game.service';
import { IconComponent } from '../icon/icon.component';

@Component({
  selector: 'bq-players-modal',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog
      #dlg
      class="bq-dialog players-modal"
      closedby="any"
      aria-labelledby="players-modal-title"
      (click)="onBackdropClick($event, dlg)"
    >
      @if (game.room(); as r) {
        <div class="modal-heading">
          <h1 id="players-modal-title" class="dialog-title">Jugadores ({{ r.players.length }})</h1>
          <button type="button" class="modal-close" aria-label="Cerrar" autofocus (click)="close()">
            <bq-icon name="cross" />
          </button>
        </div>

        @if (game.isHost()) {
          <p class="hint hint--left">Como anfitrión, puedes ceder el rol de anfitrión o expulsar jugadores.</p>
        } @else {
          <p class="hint hint--left">Equipos y jugadores en esta sala.</p>
        }

        <div class="players-modal-teams">
          @for (teamKey of ['A', 'B']; track teamKey) {
            @let key = teamKey === 'A' ? 'A' : 'B';
            @let team = r.teams[key];
            @let members = key === 'A' ? teamAPlayers() : teamBPlayers();
            <div class="team-slab" [class.team-slab--A]="key === 'A'" [class.team-slab--B]="key === 'B'"
              [style.--team-color]="team.color || (key === 'A' ? '#ffe14d' : '#ff6a55')">
              <div class="team-head">
                <span class="team-name">{{ team.name }}</span>
                <span class="team-count">{{ members.length }}</span>
              </div>

              <div class="team-players">
                @if (members.length === 0) {
                  <p class="hint">Sin jugadores</p>
                } @else {
                  @for (p of members; track p.id) {
                    <div class="player-chip" [class.me]="p.id === r.meId" [class.off]="!p.connected">
                      <div class="player-left">
                        <span class="dot" [class.off]="!p.connected"></span>
                        <span class="player-name">{{ p.name }}</span>
                        @if (p.isHost) {
                          <span class="badge">Host</span>
                        }
                      </div>

                      @if (game.isHost() && p.id !== r.meId) {
                        <div class="player-actions">
                          <button
                            type="button"
                            class="mini-btn host-promote"
                            title="Hacer anfitrión"
                            [attr.aria-label]="'Hacer anfitrión a ' + p.name"
                            [disabled]="!p.connected"
                            (click)="promoteToHost(p)"
                          >
                            <bq-icon name="crown" />
                          </button>
                          <button
                            type="button"
                            class="mini-btn danger"
                            title="Expulsar"
                            [attr.aria-label]="'Expulsar a ' + p.name"
                            (click)="kick(p)"
                          >✕</button>
                        </div>
                      }
                    </div>
                  }
                }
              </div>
            </div>
          }
        </div>
      }
    </dialog>
  `
})
export class PlayersModalComponent {
  readonly game = inject(GameService);
  private readonly confirm = inject(ConfirmService);
  private readonly dlgRef = viewChild<ElementRef<HTMLDialogElement>>('dlg');

  readonly teamAPlayers = computed(() => (this.game.room()?.players ?? []).filter((p) => p.team === 'A'));
  readonly teamBPlayers = computed(() => (this.game.room()?.players ?? []).filter((p) => p.team === 'B'));

  constructor() {
    effect(() => {
      if (!this.game.room()) {
        this.close();
      }
    });
  }

  open(): void {
    const dlg = this.dlgRef()?.nativeElement;
    if (dlg && !dlg.open) {
      dlg.showModal();
    }
  }

  close(): void {
    const dlg = this.dlgRef()?.nativeElement;
    if (dlg?.open) {
      dlg.close();
    }
  }

  onBackdropClick(event: MouseEvent, dlg: HTMLDialogElement): void {
    const rect = dlg.getBoundingClientRect();
    const outside =
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom;
    if (outside) dlg.close();
  }

  async promoteToHost(player: PlayerState): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Ceder rol de anfitrión',
      message: `¿Quieres hacer anfitrión a ${player.name}? Pasarás a ser un jugador normal.`,
      okText: 'Hacer anfitrión'
    });
    if (ok) {
      this.game.transferHost(player.id);
    }
  }

  async kick(player: PlayerState): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Expulsar jugador',
      message: `¿Seguro que quieres expulsar a ${player.name} de la sala?`,
      okText: 'Expulsar'
    });
    if (ok) {
      this.game.kickPlayer(player.id);
    }
  }
}
