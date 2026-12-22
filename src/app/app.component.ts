import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { GameService } from './services/game.service';
import { ConfirmComponent } from './components/confirm/confirm.component';
import { CountdownComponent } from './components/countdown/countdown.component';
import { GameComponent } from './components/game/game.component';
import { HomeComponent } from './components/home/home.component';
import { IconComponent } from './components/icon/icon.component';
import { LobbyComponent } from './components/lobby/lobby.component';
import { ResultsComponent } from './components/results/results.component';
import { RevealComponent } from './components/reveal/reveal.component';
import { ToastContainerComponent } from './components/toast/toast-container.component';
import { TransitionComponent } from './components/transition/transition.component';

@Component({
  selector: 'bq-root',
  standalone: true,
  imports: [
    RouterOutlet,
    HomeComponent,
    LobbyComponent,
    CountdownComponent,
    GameComponent,
    RevealComponent,
    TransitionComponent,
    ResultsComponent,
    ToastContainerComponent,
    ConfirmComponent,
    IconComponent
  ],
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AppComponent {
  readonly game = inject(GameService);
  private readonly router = inject(Router);
  readonly isAdmin = signal(window.location.hash.startsWith('#/admin'));

  constructor() {
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => {
      this.isAdmin.set(this.router.url.startsWith('/admin'));
    });
  }
}
