import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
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

  readonly teamColors = [
    '#ffe14d',
    '#ff6a55',
    '#4ea8ff',
    '#4ee6a0',
    '#b87aff',
    '#ff6ec7',
    '#ff9f43',
    '#2ee6d6'
  ];

  private readonly teamDlg = viewChild<ElementRef<HTMLDialogElement>>('teamDlg');
  private readonly playerDlg = viewChild<ElementRef<HTMLDialogElement>>('playerDlg');
  readonly editingTeam = signal<TeamId | null>(null);
  readonly managingPlayer = signal<PlayerState | null>(null);
  editTeamName = '';
  readonly editTeamColor = signal<string>('#ffe14d');
  readonly canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  readonly teamAPlayers = computed(() => (this.game.room()?.players ?? []).filter((p) => p.team === 'A'));
  readonly teamBPlayers = computed(() => (this.game.room()?.players ?? []).filter((p) => p.team === 'B'));

  readonly otherTeamColor = computed(() => {
    const r = this.game.room();
    const team = this.editingTeam();
    if (!r || !team) return '';
    const other: TeamId = team === 'A' ? 'B' : 'A';
    return (r.teams[other].color || (other === 'A' ? '#ffe14d' : '#ff6a55')).toLowerCase();
  });

  readonly availableColors = computed(() =>
    this.teamColors.filter((c) => c.toLowerCase() !== this.otherTeamColor())
  );

  readonly allTopicsSelected = computed(() => {
    const r = this.game.room();
    return Boolean(
      r &&
      r.availableTopics.length > 0 &&
      r.availableTopics.every((t) => r.config.topics.includes(t.key))
    );
  });

  readonly totalQuestionsCount = computed(() =>
    (this.game.room()?.availableTopics ?? []).reduce((sum, t) => sum + t.questionCount, 0)
  );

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
    if (r.config.topics.length === 0) return 'Selecciona al menos un tema para empezar';
    return 'Necesitas al menos un jugador conectado en cada equipo';
  });

  iconOf(icon: string): IconName {
    return (icon || 'star') as IconName;
  }

  openEditTeam(team: TeamId): void {
    const r = this.game.room();
    if (!r || !this.game.isHost()) return;
    this.sound.playClick();
    this.editingTeam.set(team);
    this.editTeamName = r.teams[team].name;
    this.editTeamColor.set(r.teams[team].color || (team === 'A' ? '#ffe14d' : '#ff6a55'));
    this.teamDlg()?.nativeElement.showModal();
  }

  closeEditTeam(): void {
    this.teamDlg()?.nativeElement.close();
    this.editingTeam.set(null);
  }

  setCustomColor(color: string): void {
    const clean = (color || '').trim().toLowerCase();
    if (clean === this.otherTeamColor()) {
      this.toast.notify('Ese color ya lo está usando el otro equipo.', { tone: 'warning' });
      return;
    }
    this.editTeamColor.set(clean);
  }

  saveEditTeam(): void {
    const team = this.editingTeam();
    const clean = this.editTeamName.trim();
    if (!team || !clean) return;
    if (this.editTeamColor().toLowerCase() === this.otherTeamColor()) {
      this.toast.notify('Los dos equipos no pueden tener el mismo color.', { tone: 'warning' });
      return;
    }
    this.sound.playClick();
    this.game.renameTeam(team, clean, this.editTeamColor());
    this.closeEditTeam();
  }

  onEditBackdropClick(event: MouseEvent, dlg: HTMLDialogElement): void {
    const rect = dlg.getBoundingClientRect();
    const outside =
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom;
    if (outside) {
      this.closeEditTeam();
    }
  }

  openPlayerMenu(player: PlayerState): void {
    if (!this.game.isHost()) return;
    this.sound.playClick();
    this.managingPlayer.set(player);
    this.playerDlg()?.nativeElement.showModal();
  }

  closePlayerMenu(): void {
    this.playerDlg()?.nativeElement.close();
    this.managingPlayer.set(null);
  }

  onPlayerBackdropClick(event: MouseEvent, dlg: HTMLDialogElement): void {
    const rect = dlg.getBoundingClientRect();
    const outside =
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom;
    if (outside) {
      this.closePlayerMenu();
    }
  }

  moveManagedPlayer(player: PlayerState): void {
    const other: TeamId = player.team === 'A' ? 'B' : 'A';
    this.sound.playClick();
    this.game.movePlayer(player.id, other);
    this.closePlayerMenu();
  }

  promoteManagedPlayer(player: PlayerState): void {
    this.closePlayerMenu();
    void this.promoteToHost(player);
  }

  kickManagedPlayer(player: PlayerState): void {
    this.closePlayerMenu();
    void this.kickPlayer(player);
  }

  toggleAllTopics(): void {
    const r = this.game.room();
    if (!r || !this.game.isHost() || r.availableTopics.length === 0) return;
    this.sound.playClick();
    const next = this.allTopicsSelected() ? [] : r.availableTopics.map((t) => t.key);
    this.game.updateConfig({ topics: next });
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
    this.sound.playClick();
    this.game.updateConfig({ questionCount: Number(val) });
  }

  setTimePerQuestion(val: string | number): void {
    this.sound.playClick();
    this.game.updateConfig({ timePerQuestion: Number(val) });
  }

  setDifficulty(val: string): void {
    this.sound.playClick();
    this.game.updateConfig({ difficulty: val as DifficultyFilter });
  }

  setAutoAdvance(val: boolean): void {
    this.sound.playClick();
    this.game.updateConfig({ autoAdvance: val });
  }

  setLifelineFifty(val: boolean): void {
    this.sound.playClick();
    this.game.updateConfig({ lifelineFifty: val });
  }

  setLifelineDouble(val: boolean): void {
    this.sound.playClick();
    this.game.updateConfig({ lifelineDouble: val });
  }

  async copyCode(): Promise<void> {
    const code = this.game.room()?.code;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      this.toast.notify(`Código de sala copiado`, { tone: 'success' });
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
      message: `¿Quieres hacer anfitrión a ${player.name}?`,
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
