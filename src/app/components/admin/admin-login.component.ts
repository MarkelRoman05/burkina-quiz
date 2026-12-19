import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AdminService } from '../../services/admin.service';
import { IconComponent } from '../icon/icon.component';

@Component({
  selector: 'bq-admin-login',
  standalone: true,
  imports: [IconComponent],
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
          <p class="hint" style="text-align: center; margin: 0 0 12px;">
            Redirigiendo a SSO…
          </p>
          @if (admin.error()) {
            <p class="error-msg">{{ admin.error() }}</p>
          }
          <button type="button" class="btn primary big" (click)="loginWithSso()">
            <bq-icon name="lock" />
            Entrar con SSO
          </button>
          <button type="button" class="btn ghost" (click)="goBack()">Volver al juego</button>
        </div>
      </section>
    </main>
  `
})
export class AdminLoginComponent implements OnInit {
  readonly admin = inject(AdminService);
  private readonly router = inject(Router);

  async ngOnInit(): Promise<void> {
    const ok = await this.admin.checkSession();
    if (ok) {
      await this.router.navigate(['/admin']);
    }
  }

  loginWithSso(): void {
    this.admin.startSsoLogin();
  }

  goBack(): void {
    void this.router.navigate(['/']);
  }
}
