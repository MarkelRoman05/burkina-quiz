import { Injectable, computed, inject, signal } from '@angular/core';
import { io, Socket } from 'socket.io-client';
import { DifficultyFilter, GamePhase, RoomConfig, RoomState, RoomTransition, TeamId, ToastTone } from '../models/game.models';
import { SoundService } from './sound.service';
import { ToastService } from './toast.service';

const SESSION_KEY = 'burkina_quiz_session';
const NAME_KEY = 'burkina_quiz_name';

interface AckRes {
  ok?: boolean;
  error?: string;
  code?: string;
  playerId?: string;
}

@Injectable({ providedIn: 'root' })
export class GameService {
  private readonly toast = inject(ToastService);
  private readonly sound = inject(SoundService);
  private readonly socket: Socket;

  readonly room = signal<RoomState | null>(null);
  readonly name = signal<string>(localStorage.getItem(NAME_KEY) || '');
  readonly pendingJoinCode = signal<string>('');
  readonly reconnecting = signal<boolean>(false);
  readonly busy = signal<boolean>(false);
  readonly connected = signal<boolean>(false);
  readonly reconnectAttempt = signal<number>(0);
  readonly clockOffsetMs = signal<number>(0);
  readonly transition = signal<RoomTransition | null>(null);

  readonly phase = computed<GamePhase>(() => this.room()?.phase ?? 'home');
  readonly me = computed(() => {
    const r = this.room();
    return r ? r.players.find((p) => p.id === r.meId) ?? null : null;
  });
  readonly isHost = computed(() => {
    const r = this.room();
    return Boolean(r && r.meId === r.hostId);
  });

  private lastPhase: GamePhase = 'home';
  private lastRoundIndex = -1;
  private transitionSeq = 0;
  private transitionTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    const initialCode = this.extractCodeFromLocation();
    if (initialCode) {
      this.pendingJoinCode.set(initialCode);
    }

    window.addEventListener('hashchange', () => {
      if (this.room()) return;
      const code = this.extractCodeFromLocation();
      if (code) {
        this.applyPendingCodeFromUrl(code);
      }
    });

    this.socket = io({ transports: ['websocket', 'polling'] });

    this.socket.io.on('reconnect_attempt', (n: number) => this.reconnectAttempt.set(n));

    this.socket.on('connect', () => {
      this.connected.set(true);
      this.reconnectAttempt.set(0);
      this.reconnecting.set(false);
      this.tryRejoinFromUrlOrSession();
    });

    this.socket.on('disconnect', () => {
      this.connected.set(false);
      if (this.room()) {
        this.reconnecting.set(true);
      }
    });

    this.socket.on('room:state', (next: RoomState) => {
      const prevPhase = this.lastPhase;
      const prevRound = this.lastRoundIndex;
      const nextRound = next.round ? next.round.index : -1;

      this.room.set(next);
      this.lastPhase = next.phase;
      this.lastRoundIndex = nextRound;
      if (next.serverNow) {
        this.clockOffsetMs.set(next.serverNow - Date.now());
      }

      if (prevPhase !== next.phase || prevRound !== nextRound) {
        if (next.phase === 'reveal' && next.reveal) {
          const me = next.players.find((p) => p.id === next.meId);
          const myOutcome = me?.team === 'B' ? next.reveal.teamB : next.reveal.teamA;
          if (myOutcome?.correct) this.sound.playCorrect();
          else this.sound.playWrong();
        } else if (next.phase === 'finished') {
          this.sound.playVictory();
        }
      }

      const targetHash = `#/room/${next.code}`;
      if (!window.location.hash.startsWith('#/admin') && window.location.hash !== targetHash) {
        history.replaceState(null, '', targetHash);
      }
    });

    this.socket.on('room:notice', (payload?: { text?: string; lead?: string; tone?: ToastTone }) => {
      if (!payload?.text) return;
      this.toast.notify(payload.text, { lead: payload.lead, tone: payload.tone ?? 'info' });
    });

    this.socket.on(
      'room:transition',
      (payload?: { kind?: 'next-question' | 'results'; by?: string; nextNumber?: number | null; total?: number }) => {
        if (!payload?.kind) return;
        if (this.transitionTimer) {
          clearTimeout(this.transitionTimer);
          this.transitionTimer = null;
        }
        this.sound.playTransition();
        this.transition.set({
          id: ++this.transitionSeq,
          kind: payload.kind,
          by: payload.by || 'Anfitrión',
          nextNumber: payload.nextNumber ?? null,
          total: payload.total ?? 0
        });
        this.transitionTimer = setTimeout(() => {
          this.transition.set(null);
          this.transitionTimer = null;
        }, 1250);
      }
    );

    this.socket.on('room:closed', (payload?: { reason?: string }) => {
      this.clearSession();
      this.room.set(null);
      this.reconnecting.set(false);
      this.transition.set(null);
      this.lastPhase = 'home';
      this.lastRoundIndex = -1;
      this.toast.notify(payload?.reason || 'La sala se ha cerrado.', { tone: 'warning' });
      if (!window.location.hash.startsWith('#/admin')) {
        window.location.hash = '#/';
      }
    });
  }

  /** Marks a request in flight; auto-clears so a lost ack never locks the UI. */
  private beginBusy(): void {
    this.busy.set(true);
    setTimeout(() => this.busy.set(false), 8000);
  }

  private saveSession(code: string, playerId: string): void {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ code, playerId }));
  }

  private loadSession(): { code: string; playerId: string } | null {
    try {
      return JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
    } catch {
      return null;
    }
  }

  private clearSession(): void {
    sessionStorage.removeItem(SESSION_KEY);
  }

  private extractCodeFromLocation(): string | null {
    const hash = window.location.hash || '';
    const hashMatch = hash.match(/^#\/room\/([A-Za-z0-9]{4})(?:[/?#]|$)/i);
    if (hashMatch) return hashMatch[1].toUpperCase();

    const pathMatch = window.location.pathname.match(/\/room\/([A-Za-z0-9]{4})(?:\/|$)/i);
    if (pathMatch) return pathMatch[1].toUpperCase();

    const params = new URLSearchParams(window.location.search);
    const paramCode = (params.get('room') || params.get('code') || '').trim().toUpperCase();
    if (/^[A-Z0-9]{4}$/.test(paramCode)) return paramCode;

    return null;
  }

  private applyPendingCodeFromUrl(urlCode: string): void {
    this.pendingJoinCode.set(urlCode);
    this.toast.notify(`Código ${urlCode} listo. Escribe tu nombre y únete.`, { tone: 'info' });
    if (!window.location.hash.startsWith('#/admin')) {
      history.replaceState(null, '', '/#/');
    }
  }

  private tryRejoinFromUrlOrSession(): void {
    const urlCode = this.extractCodeFromLocation();
    const saved = this.loadSession();

    if (saved && (!urlCode || saved.code === urlCode)) {
      this.socket.emit('room:rejoin', saved, (res: AckRes) => {
        if (res?.error) {
          this.clearSession();
          if (urlCode) {
            this.applyPendingCodeFromUrl(urlCode);
          }
        }
      });
    } else if (urlCode) {
      this.applyPendingCodeFromUrl(urlCode);
    }
  }

  createRoom(rawName: string): void {
    const clean = rawName.trim();
    if (!clean) {
      this.toast.notify('Escribe un nombre para crear una sala.', { tone: 'error' });
      return;
    }
    this.sound.playClick();
    this.name.set(clean);
    localStorage.setItem(NAME_KEY, clean);
    this.beginBusy();
    this.socket.emit('room:create', { name: clean }, (res: AckRes) => {
      this.busy.set(false);
      if (res?.error) {
        this.toast.notify(res.error, { tone: 'error' });
        return;
      }
      if (res.code && res.playerId) {
        this.saveSession(res.code, res.playerId);
      }
    });
  }

  joinRoom(rawCode: string, rawName: string): void {
    const cleanName = rawName.trim();
    const cleanCode = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    if (!cleanName) {
      this.toast.notify('Escribe tu nombre para unirte.', { tone: 'error' });
      return;
    }
    if (cleanCode.length !== 4) {
      this.toast.notify('El código debe tener 4 letras o números.', { tone: 'error' });
      return;
    }
    this.sound.playClick();
    this.name.set(cleanName);
    localStorage.setItem(NAME_KEY, cleanName);
    this.beginBusy();
    this.socket.emit('room:join', { code: cleanCode, name: cleanName }, (res: AckRes) => {
      this.busy.set(false);
      if (res?.error) {
        this.toast.notify(res.error, { tone: 'error' });
        return;
      }
      if (res.code && res.playerId) {
        this.saveSession(res.code, res.playerId);
        this.pendingJoinCode.set('');
      }
    });
  }

  leaveRoom(): void {
    this.clearSession();
    this.room.set(null);
    this.reconnecting.set(false);
    this.transition.set(null);
    this.lastPhase = 'home';
    this.lastRoundIndex = -1;
    if (!window.location.hash.startsWith('#/admin')) {
      window.location.hash = '#/';
    }
    if (this.socket.connected) {
      this.socket.emit('room:leave', {});
    }
  }

  switchTeam(team: TeamId): void {
    this.sound.playClick();
    this.socket.emit('team:switch', { team }, (res: AckRes) => {
      if (res?.error) this.toast.notify(res.error, { tone: 'error' });
    });
  }

  movePlayer(targetId: string, team: TeamId): void {
    this.socket.emit('host:movePlayer', { targetId, team }, (res: AckRes) => {
      if (res?.error) this.toast.notify(res.error, { tone: 'error' });
    });
  }

  kickPlayer(targetId: string): void {
    this.socket.emit('host:kick', { targetId }, (res: AckRes) => {
      if (res?.error) this.toast.notify(res.error, { tone: 'error' });
    });
  }

  transferHost(targetId: string): void {
    this.sound.playClick();
    this.socket.emit('host:transferHost', { targetId }, (res: AckRes) => {
      if (res?.error) this.toast.notify(res.error, { tone: 'error' });
    });
  }

  renameTeam(team: TeamId, name: string, color?: string): void {
    this.socket.emit('host:renameTeam', { team, name, color }, (res: AckRes) => {
      if (res?.error) this.toast.notify(res.error, { tone: 'error' });
    });
  }

  updateConfig(patch: Partial<RoomConfig> & { difficulty?: DifficultyFilter }): void {
    this.socket.emit('host:config', patch, (res: AckRes) => {
      if (res?.error) this.toast.notify(res.error, { tone: 'error' });
    });
  }

  startGame(): void {
    this.sound.playClick();
    this.beginBusy();
    this.socket.emit('game:start', {}, (res: AckRes) => {
      this.busy.set(false);
      if (res?.error) this.toast.notify(res.error, { tone: 'error' });
    });
  }

  answer(optionIndex: number): void {
    this.sound.playClick();
    this.socket.emit('game:answer', { optionIndex }, (res: AckRes) => {
      if (res?.error) this.toast.notify(res.error, { tone: 'error' });
    });
  }

  useLifeline(type: 'fifty' | 'double'): void {
    this.socket.emit('game:useLifeline', { type }, (res: AckRes) => {
      if (res?.error) {
        this.toast.notify(res.error, { tone: 'error' });
      } else {
        this.sound.playPowerup();
      }
    });
  }

  next(): void {
    this.sound.playClick();
    this.socket.emit('game:next', {}, (res: AckRes) => {
      if (res?.error) this.toast.notify(res.error, { tone: 'error' });
    });
  }

  backToLobby(): void {
    this.sound.playClick();
    this.socket.emit('game:backToLobby', {}, (res: AckRes) => {
      if (res?.error) this.toast.notify(res.error, { tone: 'error' });
    });
  }
}
