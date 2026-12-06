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

  readonly name = signal(this.game.name());
  readonly code = signal(this.game.pendingJoinCode());
  readonly codeFocused = signal(false);

  private readonly helpDlg = viewChild<ElementRef<HTMLDialogElement>>('helpDlg');
  private readonly gamesDlg = viewChild<ElementRef<HTMLDialogElement>>('gamesDlg');

  constructor() {
    effect(() => {
      const pending = this.game.pendingJoinCode();
      if (pending) {
        this.code.set(pending);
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
    const extracted = this.extractCodeFromText(value);
    this.code.set(extracted);
  }

  onCodePaste(event: ClipboardEvent): void {
    const pasted = event.clipboardData?.getData('text') || '';
    if (!pasted) return;
    event.preventDefault();
    this.code.set(this.extractCodeFromText(pasted));
  }

  private extractCodeFromText(raw: string): string {
    const linkMatch = raw.match(/(?:#\/room\/|\/room\/|[?&](?:room|code)=)([A-Za-z0-9]{4})(?:[/?#&]|$)/i);
    if (linkMatch) {
      return linkMatch[1].toUpperCase();
    }
    return raw
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 4);
  }

  create(): void {
    this.game.createRoom(this.name());
  }

  join(): void {
    this.game.joinRoom(this.code(), this.name());
  }
}
