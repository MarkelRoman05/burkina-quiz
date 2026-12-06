import { Routes } from '@angular/router';
import { AdminLoginComponent } from './components/admin/admin-login.component';
import { AdminPanelComponent } from './components/admin/admin-panel.component';

export const routes: Routes = [
  { path: 'admin/login', component: AdminLoginComponent },
  { path: 'admin', component: AdminPanelComponent }
];
