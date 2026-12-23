import { ChangeDetectionStrategy, Component, ElementRef, OnInit, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AdminQuestion, AdminRoom, AdminTopic, Difficulty, IconName } from '../../models/game.models';
import { AdminService } from '../../services/admin.service';
import { ConfirmService } from '../../services/confirm.service';
import { ToastService } from '../../services/toast.service';
import { IconComponent } from '../icon/icon.component';

interface EditingTopic {
  isNew: boolean;
  key: string;
  label: string;
  icon: string;
  disabled: boolean;
  questions: AdminQuestion[];
  mode: 'individual' | 'json';
  jsonText: string;
}

@Component({
  selector: 'bq-admin-panel',
  standalone: true,
  imports: [FormsModule, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'closeProfileMenu()',
    '(document:keydown.escape)': 'closeProfileMenu()'
  },
  styles: [
    `
      .admin-top-header {
        flex-wrap: wrap;
        gap: 10px;
      }
      .admin-header-actions {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-left: auto;
      }
      .back-game-btn {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        white-space: nowrap;
      }
      .action-svg {
        width: 15px;
        height: 15px;
        flex: none;
      }
      .sso-profile {
        position: relative;
      }
      .sso-profile-btn {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        padding: 4px 10px 4px 5px;
        border-radius: 999px;
        border: 1px solid var(--line);
        background: var(--panel);
        color: var(--ink);
        font-size: 13px;
        font-weight: 600;
        line-height: 1;
        transition: border-color 150ms ease, background-color 150ms ease;
      }
      .sso-profile-btn:hover,
      .sso-profile-btn.open {
        border-color: var(--lemon);
        background: var(--panel-2);
      }
      .sso-avatar {
        width: 24px;
        height: 24px;
        border-radius: 999px;
        background: var(--lemon);
        color: var(--deep);
        font-size: 12px;
        font-weight: 800;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex: none;
      }
      .sso-profile-name {
        max-width: 110px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .sso-chevron {
        width: 14px;
        height: 14px;
        color: var(--muted);
        flex: none;
        transition: transform 150ms ease;
      }
      .sso-profile-btn.open .sso-chevron {
        transform: rotate(180deg);
      }
      .sso-profile-menu {
        position: absolute;
        top: calc(100% + 8px);
        right: 0;
        min-width: 244px;
        padding: 10px;
        border-radius: 14px;
        border: 1px solid var(--line);
        background: var(--panel);
        box-shadow: 0 18px 40px -10px rgba(0, 0, 0, 0.72);
        z-index: 50;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .sso-profile-meta {
        padding: 2px 4px;
      }
      .sso-profile-user {
        font-size: 14px;
        font-weight: 700;
        color: var(--ink);
      }
      .sso-profile-badge {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        margin-top: 3px;
        font-size: 12px;
        font-weight: 600;
        color: var(--green);
      }
      .sso-status-dot {
        width: 7px;
        height: 7px;
        border-radius: 999px;
        background: var(--green);
        box-shadow: 0 0 8px rgba(78, 230, 160, 0.65);
        flex: none;
      }
      .sso-menu-divider {
        height: 1px;
        background: var(--line);
        opacity: 0.7;
      }
      .sso-logout-item {
        width: 100%;
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 10px;
        border: none;
        border-radius: 10px;
        background: transparent;
        color: var(--tomato);
        font-size: 13px;
        font-weight: 600;
        text-align: left;
        transition: background-color 150ms ease;
      }
      .sso-logout-item:hover {
        background: rgba(255, 106, 85, 0.14);
      }
    `
  ],
  template: `
    <main class="shell shell--wide">
      <section class="view view--top">
        <header class="admin-header admin-top-header">
          <h2><bq-icon name="lock" /> Panel Admin</h2>
          <div class="admin-header-actions">
            <button
              type="button"
              class="btn ghost small back-game-btn"
              (click)="goToGame()"
              title="Volver al juego sin cerrar la sesión SSO"
            >
              <svg
                class="action-svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M19 12H5" />
                <path d="m12 19-7-7 7-7" />
              </svg>
              <span>Volver al juego</span>
            </button>

            <div class="sso-profile" (click)="$event.stopPropagation()">
              <button
                type="button"
                class="sso-profile-btn"
                [class.open]="profileMenuOpen()"
                aria-haspopup="menu"
                [attr.aria-expanded]="profileMenuOpen()"
                aria-label="Perfil de sesión SSO"
                (click)="toggleProfileMenu()"
              >
                <span class="sso-avatar" aria-hidden="true">{{ userInitial() }}</span>
                <span class="sso-profile-name">{{ admin.username() || 'Markel05' }}</span>
                <svg
                  class="sso-chevron"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2.2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>

              @if (profileMenuOpen()) {
                <div class="sso-profile-menu" role="menu" aria-label="Información de sesión SSO">
                  <div class="sso-profile-meta">
                    <div class="sso-profile-user">{{ admin.username() || 'Markel05' }}</div>
                    <div class="sso-profile-badge">
                      <span class="sso-status-dot" aria-hidden="true"></span>
                      <span>Sesión iniciada mediante SSO</span>
                    </div>
                  </div>
                  <div class="sso-menu-divider" role="separator"></div>
                  <button type="button" class="sso-logout-item" role="menuitem" (click)="logout()">
                    <svg
                      class="action-svg"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                      <polyline points="16 17 21 12 16 7" />
                      <line x1="21" y1="12" x2="9" y2="12" />
                    </svg>
                    <span>Cerrar sesión SSO</span>
                  </button>
                </div>
              }
            </div>
          </div>
        </header>

        <div class="admin-tabs">
          <button
            type="button"
            class="tab-btn"
            [class.active]="activeTab() === 'topics'"
            (click)="switchTab('topics')"
          >
            Temas ({{ admin.topics().length }})
          </button>
          <button
            type="button"
            class="tab-btn"
            [class.active]="activeTab() === 'rooms'"
            (click)="switchTab('rooms')"
          >
            Salas activas
          </button>
        </div>

        @if (activeTab() === 'topics') {
          @if (editing(); as ed) {
            <div class="card">
              <div class="admin-header">
                <h3>{{ ed.isNew ? 'Nuevo tema' : 'Editar: ' + ed.label }}</h3>
                <button type="button" class="btn ghost small" (click)="cancelEdit()">Cancelar</button>
              </div>

              <div class="q-options-grid">
                <div class="field-group">
                  <label for="topic-label">Nombre del tema</label>
                  <input id="topic-label" type="text" [(ngModel)]="ed.label" placeholder="Ej. Cine, Historia…" />
                </div>
                <div class="field-group">
                  <label for="topic-icon">Icono</label>
                  <select id="topic-icon" [(ngModel)]="ed.icon">
                    @for (ic of iconOptions; track ic.value) {
                      <option [value]="ic.value">{{ ic.label }}</option>
                    }
                  </select>
                </div>
              </div>

              @if (!ed.isNew) {
                <label class="config-row">
                  <span>Tema activo para jugar</span>
                  <span class="switch">
                    <input
                      type="checkbox"
                      [ngModel]="!ed.disabled"
                      (ngModelChange)="ed.disabled = !$event"
                    />
                    <i aria-hidden="true"></i>
                  </span>
                </label>
              }

              <div class="admin-header">
                <label>Preguntas ({{ ed.questions.length }})</label>
                <div class="mode-toggle">
                  <button
                    type="button"
                    class="mode-btn"
                    [class.active]="ed.mode === 'individual'"
                    (click)="setEditMode('individual')"
                  >Una a una</button>
                  <button
                    type="button"
                    class="mode-btn"
                    [class.active]="ed.mode === 'json'"
                    (click)="setEditMode('json')"
                  >JSON</button>
                </div>
              </div>

              @if (ed.mode === 'json') {
                <textarea
                  class="json-textarea"
                  [(ngModel)]="ed.jsonText"
                  placeholder='[{"question":"...","options":["A","B","C","D"],"correct":0,"difficulty":"media","explanation":"..."}]'
                ></textarea>
              } @else {
                <div #questionsList class="q-editor-list" aria-label="Preguntas del tema">
                  @for (q of ed.questions; track q.id; let idx = $index) {
                    <div class="q-editor-card">
                      <div class="admin-header">
                        <span class="eyebrow">Pregunta {{ idx + 1 }}</span>
                        <button type="button" class="mini-btn danger" (click)="removeQuestion(idx)">Borrar</button>
                      </div>
                      <input type="text" [(ngModel)]="q.question" placeholder="Enunciado de la pregunta…" />
                      <div class="q-options-grid">
                        @for (oi of [0, 1, 2, 3]; track oi) {
                          <input
                            type="text"
                            [ngModel]="q.options[oi]"
                            (ngModelChange)="q.options[oi] = $event"
                            [placeholder]="'Opción ' + letters[oi]"
                          />
                        }
                      </div>
                      <div class="q-options-grid">
                        <select [(ngModel)]="q.correct" [attr.aria-label]="'Respuesta correcta de la pregunta ' + (idx + 1)">
                          @for (oi of [0, 1, 2, 3]; track oi) {
                            <option [ngValue]="oi">Correcta: {{ letters[oi] }}</option>
                          }
                        </select>
                        <select [(ngModel)]="q.difficulty" [attr.aria-label]="'Dificultad de la pregunta ' + (idx + 1)">
                          <option value="facil">Dificultad: Fácil</option>
                          <option value="media">Dificultad: Media</option>
                          <option value="dificil">Dificultad: Difícil</option>
                        </select>
                      </div>
                      <input type="text" [(ngModel)]="q.explanation" placeholder="Explicación breve (opcional)" />
                    </div>
                  }
                </div>
                <button type="button" class="btn ghost small" (click)="addQuestion()">+ Añadir pregunta</button>
              }

              @if (localError() || admin.error()) {
                <p class="error-msg">{{ localError() || admin.error() }}</p>
              }

              <button type="button" class="btn primary big" [disabled]="admin.loading()" (click)="saveTopic()">
                {{ admin.loading() ? 'Guardando…' : 'Guardar tema' }}
              </button>
            </div>
          } @else {
            <div class="card">
              <div class="admin-header">
                <h3>Banco de temas y preguntas</h3>
                <button type="button" class="btn primary small" (click)="openNewTopic()">+ Nuevo tema</button>
              </div>
              <div class="admin-list">
                @for (topic of admin.topics(); track topic.key) {
                  <div class="admin-item">
                    <div class="admin-item-meta">
                      <div class="admin-item-title">
                        <bq-icon [name]="iconOf(topic.icon)" />
                        {{ topic.label }}
                        @if (topic.disabled) {
                          <span>(Desactivado)</span>
                        }
                      </div>
                      <div class="admin-item-sub">
                        {{ topic.questions.length }} preguntas · {{ topic.builtIn ? 'Base' : 'Personalizado' }}
                      </div>
                    </div>
                    <div class="admin-item-actions">
                      <button type="button" class="btn ghost small" (click)="openEditTopic(topic)">Editar</button>
                      <button type="button" class="btn secondary small" (click)="deleteTopic(topic)">
                        {{ topic.builtIn ? 'Desactivar' : 'Borrar' }}
                      </button>
                    </div>
                  </div>
                }
              </div>
            </div>
          }
        } @else {
          <div class="card">
            <div class="admin-header">
              <h3>Salas activas ({{ admin.rooms().length }})</h3>
              <button type="button" class="btn ghost small" (click)="admin.loadRooms()">Actualizar</button>
            </div>
            @if (admin.rooms().length === 0) {
              <p class="hint">No hay ninguna sala activa ahora mismo.</p>
            } @else {
              <div class="admin-list">
                @for (r of admin.rooms(); track r.code) {
                  <div class="admin-item">
                    <div class="admin-item-meta">
                      <div class="admin-item-title">Sala {{ r.code }} · {{ phaseLabel(r.phase) }}</div>
                      <div class="admin-item-sub">
                        {{ r.connected }}/{{ r.players }} conectados ({{ r.teamACount }}v{{ r.teamBCount }}) ·
                        Marcador {{ r.scoreA }} - {{ r.scoreB }}
                      </div>
                    </div>
                    <button type="button" class="btn secondary small" (click)="closeRoom(r)">Cerrar sala</button>
                  </div>
                }
              </div>
            }
          </div>
        }
      </section>
    </main>
  `
})
export class AdminPanelComponent implements OnInit {
  readonly admin = inject(AdminService);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  private readonly questionsList = viewChild<ElementRef<HTMLDivElement>>('questionsList');

  readonly activeTab = signal<'topics' | 'rooms'>('topics');
  readonly editing = signal<EditingTopic | null>(null);
  readonly localError = signal<string | null>(null);
  readonly profileMenuOpen = signal(false);
  readonly letters = ['A', 'B', 'C', 'D'];
  readonly iconOptions = [
    { value: 'ball', label: 'Fútbol' },
    { value: 'globe', label: 'Mundo' },
    { value: 'columns', label: 'Política' },
    { value: 'film', label: 'Cine y Series' },
    { value: 'music', label: 'Música' },
    { value: 'gamepad', label: 'Videojuegos' },
    { value: 'flask', label: 'Ciencia' },
    { value: 'book', label: 'Historia / Libro' },
    { value: 'bolt', label: 'Rayo' },
    { value: 'trophy', label: 'Trofeo' },
    { value: 'star', label: 'Estrella' }
  ];

  async ngOnInit(): Promise<void> {
    const ok = await this.admin.checkSession();
    if (!ok) {
      await this.router.navigate(['/admin/login']);
      return;
    }
    await this.admin.loadTopics();
  }

  iconOf(icon: string): IconName {
    return (icon || 'star') as IconName;
  }

  phaseLabel(phase: string): string {
    const labels: Record<string, string> = {
      lobby: 'Sala de espera',
      question: 'En pregunta',
      reveal: 'Revelación',
      finished: 'Finalizada'
    };
    return labels[phase] || phase;
  }

  userInitial(): string {
    const name = (this.admin.username() || 'M').trim();
    return (name[0] || 'M').toUpperCase();
  }

  toggleProfileMenu(): void {
    this.profileMenuOpen.update((v) => !v);
  }

  closeProfileMenu(): void {
    if (this.profileMenuOpen()) {
      this.profileMenuOpen.set(false);
    }
  }

  goToGame(): void {
    this.closeProfileMenu();
    void this.router.navigate(['/']);
  }

  logout(): void {
    this.closeProfileMenu();
    void this.admin.logout();
  }

  async switchTab(tab: 'topics' | 'rooms'): Promise<void> {
    this.activeTab.set(tab);
    this.editing.set(null);
    this.localError.set(null);
    this.admin.error.set(null);
    if (tab === 'topics') await this.admin.loadTopics();
    else await this.admin.loadRooms();
  }

  openNewTopic(): void {
    this.localError.set(null);
    this.admin.error.set(null);
    this.editing.set({
      isNew: true,
      key: '',
      label: '',
      icon: 'star',
      disabled: false,
      questions: [
        {
          id: `q-${Date.now()}`,
          question: '',
          options: ['', '', '', ''],
          correct: 0,
          difficulty: 'media',
          explanation: ''
        }
      ],
      mode: 'individual',
      jsonText: '[]'
    });
  }

  openEditTopic(topic: AdminTopic): void {
    this.localError.set(null);
    this.admin.error.set(null);
    this.editing.set({
      isNew: false,
      key: topic.key,
      label: topic.label,
      icon: topic.icon || 'star',
      disabled: topic.disabled,
      questions: topic.questions.map((q) => ({ ...q, options: [...q.options] })),
      mode: 'individual',
      jsonText: JSON.stringify(topic.questions, null, 2)
    });
  }

  cancelEdit(): void {
    this.editing.set(null);
    this.localError.set(null);
    this.admin.error.set(null);
  }

  setEditMode(mode: 'individual' | 'json'): void {
    const ed = this.editing();
    if (!ed || ed.mode === mode) return;
    if (mode === 'json') {
      this.editing.set({
        ...ed,
        jsonText: JSON.stringify(ed.questions, null, 2),
        mode: 'json'
      });
    } else {
      try {
        const parsed = JSON.parse(ed.jsonText) as AdminQuestion[];
        if (!Array.isArray(parsed)) throw new Error('Debe ser un array');
        const questions = parsed.map((q, i) => ({
          id: q.id || `q-${Date.now()}-${i}`,
          question: q.question || '',
          options: Array.isArray(q.options) && q.options.length === 4 ? [...q.options] : ['', '', '', ''],
          correct: Number.isInteger(q.correct) ? q.correct : 0,
          difficulty: (['facil', 'media', 'dificil'].includes(q.difficulty) ? q.difficulty : 'media') as Difficulty,
          explanation: q.explanation || ''
        }));
        this.editing.set({
          ...ed,
          questions,
          mode: 'individual'
        });
      } catch {
        this.toast.notify('Corrige el JSON antes de cambiar de vista.', { tone: 'error' });
      }
    }
  }

  addQuestion(): void {
    const ed = this.editing();
    if (!ed) return;
    this.editing.set({
      ...ed,
      questions: [
        ...ed.questions,
        {
          id: `q-${Date.now()}-${ed.questions.length}`,
          question: '',
          options: ['', '', '', ''],
          correct: 0,
          difficulty: 'media',
          explanation: ''
        }
      ]
    });
    requestAnimationFrame(() => {
      const el = this.questionsList()?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }

  removeQuestion(index: number): void {
    const ed = this.editing();
    if (!ed) return;
    this.editing.set({
      ...ed,
      questions: ed.questions.filter((_, i) => i !== index)
    });
  }

  async saveTopic(): Promise<void> {
    const ed = this.editing();
    if (!ed) return;
    this.localError.set(null);
    let questions = ed.questions;
    if (ed.mode === 'json') {
      try {
        const parsed = JSON.parse(ed.jsonText);
        if (!Array.isArray(parsed)) throw new Error('El JSON debe ser un array de preguntas.');
        questions = parsed;
      } catch (err) {
        this.localError.set(`JSON inválido: ${err instanceof Error ? err.message : String(err)}`);
        return;
      }
    }
    const ok = await this.admin.saveTopic({
      isNew: ed.isNew,
      key: ed.key,
      label: ed.label,
      icon: ed.icon,
      disabled: ed.disabled,
      questions
    });
    if (ok) {
      this.editing.set(null);
    }
  }

  async deleteTopic(topic: AdminTopic): Promise<void> {
    const ok = await this.confirm.ask({
      title: topic.builtIn ? 'Desactivar tema' : 'Eliminar tema',
      message: topic.builtIn
        ? `¿Desactivar "${topic.label}"? Podrás reactivarlo editándolo.`
        : `¿Eliminar permanentemente "${topic.label}" y sus ${topic.questions.length} preguntas?`,
      okText: topic.builtIn ? 'Desactivar' : 'Eliminar'
    });
    if (ok) await this.admin.deleteTopic(topic);
  }

  async closeRoom(room: AdminRoom): Promise<void> {
    const ok = await this.confirm.ask({
      title: `Cerrar sala ${room.code}`,
      message: `¿Seguro que quieres cerrar la sala ${room.code} con ${room.players} jugadores?`,
      okText: 'Cerrar sala'
    });
    if (ok) await this.admin.closeRoom(room.code);
  }
}
