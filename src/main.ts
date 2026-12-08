import { bootstrapApplication } from '@angular/platform-browser';
import { AppComponent } from './app/app.component';
import { appConfig } from './app/app.config';
import { captureInstallPrompt } from './app/pwa-install';

captureInstallPrompt();

bootstrapApplication(AppComponent, appConfig).catch((err) => {
  console.error('Error al iniciar Burkina Quiz', err);
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}
