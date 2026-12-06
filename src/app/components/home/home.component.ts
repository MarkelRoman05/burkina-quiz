import { ChangeDetectionStrategy, Component, ElementRef, HostListener, effect, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { GameService } from '../../services/game.service';
import { SoundService } from '../../services/sound.service';
import { IconComponent } from '../icon/icon.component';

@Component({
  selector: 'bq-home',
  standalone: true,
  imports: [FormsModule, RouterLink, IconComponent],
  templateUrl: './home.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HomeComponent {
  readonly game = inject(GameService);
  readonly sound = inject(SoundService);

  name = this.game.name();
  code = this.game.pendingJoinCode();
  readonly codeFocused = signal(false);

  private readonly helpDlg = viewChild<ElementRef<HTMLDialogElement>>('helpDlg');
  private readonly gamesDlg = viewChild<ElementRef<HTMLDialogElement>>('gamesDlg');

  constructor() {
    effect(() => {
      const pending = this.game.pendingJoinCode();
      if (pending && !this.code) {
        this.code = pending;
      }
    });
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    // Native <dialog> handles Escape automatically
  }

  openHelp(): void {
    this.helpDlg()?.nativeElement.showModal();
  }

  closeHelp(): void {
    this.helpDlg()?.nativeElement.close();
  }

  openGames(): void {
    this.gamesDlg()?.nativeElement.showModal();
  }

  closeGames(): void {
    this.gamesDlg()?.nativeElement.close();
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

  setCode(value: string): void {
    this.code = value
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 4);
  }

  create(): void {
    this.game.createRoom(this.name);
  }

  join(): void {
    this.game.joinRoom(this.code, this.name);
  }
}
