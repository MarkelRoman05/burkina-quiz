import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DifficultyFilter, IconName, PlayerState, TeamId } from '../../models/game.models';
import { ConfirmService } from '../../services/confirm.service';
import { GameService } from '../../services/game.service';
import { SoundService } from '../../services/sound.service';
import { ToastService } from '../../services/toast.service';
import { IconComponent } from '../icon/icon.component';

@Component({
  selector: 'bq-lobby',
  standalone: true,
  imports: [FormsModule, IconComponent],
  templateUrl: './lobby.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LobbyComponent {
  readonly game = inject(GameService);
  readonly sound = inject(SoundService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);

  readonly renamingTeam = signal<TeamId | null>(null);
  renameDraft = '';
  readonly canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  readonly teamAPlayers = computed(() => (this.game.room()?.players ?? []).filter((p) => p.team === 'A'));
  readonly teamBPlayers = computed(() => (this.game.room()?.players ?? []).filter((p) => p.team === 'B'));

  readonly canStart = computed(() => {
    const r = this.game.room();
    if (!r) return false;
    const connA = this.teamAPlayers().filter((p) => p.connected).length;
    const connB = this.teamBPlayers().filter((p) => p.connected).length;
    return connA >= 1 && connB >= 1 && r.config.topics.length > 0;
  });

  readonly startHint = computed(() => {
    const r = this.game.room();
    if (!r) return '';
    if (r.config.topics.length === 0) return 'Selecciona al menos un tema para empezar.';
    return 'Necesitas al menos 1 jugador conectado en cada equipo (1v1, 2v2, 3v2...).';
  });

  iconOf(icon: string): IconName {
    return (icon || 'star') as IconName;
  }

  startRename(team: TeamId): void {
    const r = this.game.room();
    if (!r) return;
    this.renameDraft = r.teams[team].name;
    this.renamingTeam.set(team);
  }

  commitRename(team: TeamId): void {
    const clean = this.renameDraft.trim();
    if (clean) {
      this.game.renameTeam(team, clean);
    }
    this.renamingTeam.set(null);
  }

  toggleTopic(key: string): void {
    const r = this.game.room();
    if (!r || !this.game.isHost()) return;
    this.sound.playClick();
    const exists = r.config.topics.includes(key);
    const next = exists ? r.config.topics.filter((k) => k !== key) : [...r.config.topics, key];
    this.game.updateConfig({ topics: next });
  }

  setQuestionCount(val: string | number): void {
    this.game.updateConfig({ questionCount: Number(val) });
  }

  setTimePerQuestion(val: string | number): void {
    this.game.updateConfig({ timePerQuestion: Number(val) });
  }

  setDifficulty(val: string): void {
    this.game.updateConfig({ difficulty: val as DifficultyFilter });
  }

  setAutoAdvance(val: boolean): void {
    this.game.updateConfig({ autoAdvance: val });
  }

  setLifelineFifty(val: boolean): void {
    this.game.updateConfig({ lifelineFifty: val });
  }

  setLifelineDouble(val: boolean): void {
    this.game.updateConfig({ lifelineDouble: val });
  }

  async copyCode(): Promise<void> {
    const code = this.game.room()?.code;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      this.toast.notify(`Código ${code} copiado.`, { tone: 'success' });
    } catch {
      this.toast.notify(`Código de sala: ${code}`, { tone: 'info' });
    }
  }

  async shareCode(): Promise<void> {
    const code = this.game.room()?.code;
    if (!code) return;
    const url = `${window.location.origin}/#/room/${code}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Burkina Quiz',
          text: `Únete a mi partida de Burkina Quiz (código ${code})`,
          url
        });
        return;
      } catch {
        // fallback to copy
      }
    }
    await this.copyCode();
  }

  async promoteToHost(player: PlayerState): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Ceder rol de anfitrión',
      message: `¿Quieres hacer anfitrión a ${player.name}? Pasarás a ser un jugador normal.`,
      okText: 'Hacer anfitrión'
    });
    if (ok) this.game.transferHost(player.id);
  }

  async kickPlayer(player: PlayerState): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Expulsar jugador',
      message: `¿Seguro que quieres expulsar a ${player.name} de la sala?`,
      okText: 'Expulsar'
    });
    if (ok) this.game.kickPlayer(player.id);
  }

  async leave(): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Salir de la sala',
      message: '¿Seguro que quieres abandonar esta sala?',
      okText: 'Salir'
    });
    if (ok) this.game.leaveRoom();
  }
}
