import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AdminService } from '../../services/admin.service';
import { IconComponent } from '../icon/icon.component';

@Component({
  selector: 'bq-admin-login',
  standalone: true,
  imports: [FormsModule, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="shell">
      <section class="view">
        <header class="hero">
          <div class="logo"><bq-icon name="lock" /></div>
          <h1>
            <span class="h1-small">Burkina Quiz</span>
            <span class="h1-big">Admin</span>
          </h1>
        </header>
        <div class="card">
          <form class="field-group" (ngSubmit)="submit()">
            <label for="admin-user">Usuario</label>
            <input
              id="admin-user"
              type="text"
              name="username"
              [(ngModel)]="username"
              placeholder="Usuario"
              autocomplete="username"
              [disabled]="admin.loading()"
            />
            <label for="admin-pass">Contraseña</label>
            <input
              id="admin-pass"
              type="password"
              name="password"
              [(ngModel)]="password"
              placeholder="Contraseña"
              autocomplete="current-password"
              [disabled]="admin.loading()"
            />
            @if (admin.error()) {
              <p class="error-msg">{{ admin.error() }}</p>
            }
            <button type="submit" class="btn primary big" [disabled]="admin.loading()">
              <bq-icon name="lock" />
              {{ admin.loading() ? 'Entrando…' : 'Entrar al panel' }}
            </button>
          </form>
          <button type="button" class="btn ghost" (click)="goBack()">Volver al juego</button>
        </div>
      </section>
    </main>
  `
})
export class AdminLoginComponent implements OnInit {
  readonly admin = inject(AdminService);
  private readonly router = inject(Router);

  username = '';
  password = '';

  async ngOnInit(): Promise<void> {
    const ok = await this.admin.checkSession();
    if (ok) {
      await this.router.navigate(['/admin']);
    }
  }

  async submit(): Promise<void> {
    if (!this.username.trim() || !this.password) return;
    const ok = await this.admin.login(this.username, this.password);
    if (ok) {
      await this.router.navigate(['/admin']);
    }
  }

  goBack(): void {
    void this.router.navigate(['/']);
  }
}
