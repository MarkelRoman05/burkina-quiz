import { Injectable, inject, signal } from '@angular/core';
import { AdminQuestion, AdminRoom, AdminTopic } from '../models/game.models';
import { ToastService } from './toast.service';

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly toast = inject(ToastService);

  readonly checked = signal(false);
  readonly isAuthenticated = signal(false);
  readonly username = signal('');
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly topics = signal<AdminTopic[]>([]);
  readonly rooms = signal<AdminRoom[]>([]);

  private csrfToken = '';

  private redirectToSso(): void {
    this.isAuthenticated.set(false);
    this.csrfToken = '';
    window.location.href = '/api/admin/sso';
  }

  private async apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...((options.headers as Record<string, string>) || {})
    };
    if (options.method && options.method !== 'GET' && this.csrfToken) {
      headers['X-CSRF-Token'] = this.csrfToken;
    }
    const res = await fetch(url, {
      credentials: 'same-origin',
      redirect: 'manual',
      ...options,
      headers
    });
    if (res.type === 'opaqueredirect' || res.status === 401) {
      this.redirectToSso();
      throw new Error('SSO requerido');
    }
    const data = (await res.json().catch(() => ({}))) as T & { error?: string };
    if (!res.ok) {
      throw new Error(data.error || `Error ${res.status}`);
    }
    return data;
  }

  async checkSession(): Promise<boolean> {
    if (this.checked()) return this.isAuthenticated();
    this.loading.set(true);
    this.error.set(null);
    try {
      const data = await this.apiFetch<{ authenticated: boolean; username?: string; csrfToken?: string }>(
        '/api/admin/me'
      );
      this.checked.set(true);
      this.isAuthenticated.set(Boolean(data.authenticated));
      this.username.set(data.username || '');
      this.csrfToken = data.csrfToken || '';
      if (!this.isAuthenticated()) {
        this.redirectToSso();
      }
      return this.isAuthenticated();
    } catch {
      this.checked.set(true);
      this.isAuthenticated.set(false);
      return false;
    } finally {
      this.loading.set(false);
    }
  }

  startSsoLogin(): void {
    this.redirectToSso();
  }

  async login(username: string, password: string): Promise<boolean> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const csrfRes = await this.apiFetch<{ csrfToken: string }>('/api/admin/csrf');
      this.csrfToken = csrfRes.csrfToken;
      const res = await this.apiFetch<{ ok: boolean; username: string; csrfToken: string }>('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({ username: username.trim(), password })
      });
      this.isAuthenticated.set(true);
      this.checked.set(true);
      this.username.set(res.username || username.trim());
      this.csrfToken = res.csrfToken;
      this.toast.notify('Sesión de admin iniciada.', { tone: 'success' });
      return true;
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'Error de autenticación');
      return false;
    } finally {
      this.loading.set(false);
    }
  }

  async logout(): Promise<void> {
    let logoutUrl = `https://sso.markel05.me/logout?rd=${encodeURIComponent(window.location.origin + '/')}`;
    try {
      const res = await fetch('/api/admin/logout', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...(this.csrfToken ? { 'X-CSRF-Token': this.csrfToken } : {})
        },
        body: '{}'
      });
      if (res.ok) {
        const data = (await res.json().catch(() => ({}))) as { logoutUrl?: string };
        if (typeof data.logoutUrl === 'string' && data.logoutUrl.startsWith('https://sso.markel05.me/')) {
          logoutUrl = data.logoutUrl;
        }
      }
    } catch {
      // ignore
    }
    this.checked.set(false);
    this.isAuthenticated.set(false);
    this.username.set('');
    this.csrfToken = '';
    this.topics.set([]);
    this.rooms.set([]);
    window.location.href = logoutUrl;
  }

  async loadTopics(): Promise<void> {
    this.loading.set(true);
    try {
      const data = await this.apiFetch<{ topics: AdminTopic[] }>('/api/admin/topics');
      this.topics.set(data.topics || []);
    } catch (err) {
      this.toast.notify(err instanceof Error ? err.message : 'Error al cargar temas', { tone: 'error' });
    } finally {
      this.loading.set(false);
    }
  }

  async loadRooms(): Promise<void> {
    this.loading.set(true);
    try {
      const data = await this.apiFetch<{ rooms: AdminRoom[] }>('/api/admin/rooms');
      this.rooms.set(data.rooms || []);
    } catch (err) {
      this.toast.notify(err instanceof Error ? err.message : 'Error al cargar salas', { tone: 'error' });
    } finally {
      this.loading.set(false);
    }
  }

  async saveTopic(payload: {
    isNew: boolean;
    key: string;
    label: string;
    icon: string;
    disabled: boolean;
    questions: AdminQuestion[];
  }): Promise<boolean> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const body = JSON.stringify({
        key: payload.key,
        label: payload.label,
        icon: payload.icon,
        disabled: payload.disabled,
        questions: payload.questions
      });
      const data = payload.isNew
        ? await this.apiFetch<{ topics: AdminTopic[] }>('/api/admin/topics', { method: 'POST', body })
        : await this.apiFetch<{ topics: AdminTopic[] }>(`/api/admin/topics/${encodeURIComponent(payload.key)}`, {
            method: 'PUT',
            body
          });
      this.topics.set(data.topics || []);
      this.toast.notify('Tema guardado correctamente.', { tone: 'success' });
      return true;
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'Error al guardar');
      return false;
    } finally {
      this.loading.set(false);
    }
  }

  async deleteTopic(topic: AdminTopic): Promise<void> {
    this.loading.set(true);
    try {
      const data = await this.apiFetch<{ topics: AdminTopic[] }>(
        `/api/admin/topics/${encodeURIComponent(topic.key)}`,
        { method: 'DELETE' }
      );
      this.topics.set(data.topics || []);
      this.toast.notify(topic.builtIn ? 'Tema desactivado.' : 'Tema eliminado.', { tone: 'success' });
    } catch (err) {
      this.toast.notify(err instanceof Error ? err.message : 'Error al eliminar tema', { tone: 'error' });
    } finally {
      this.loading.set(false);
    }
  }

  async closeRoom(code: string): Promise<void> {
    try {
      await this.apiFetch(`/api/admin/rooms/${encodeURIComponent(code)}`, { method: 'DELETE' });
      await this.loadRooms();
      this.toast.notify(`Sala ${code} cerrada.`, { tone: 'success' });
    } catch (err) {
      this.toast.notify(err instanceof Error ? err.message : 'Error al cerrar sala', { tone: 'error' });
    }
  }
}
