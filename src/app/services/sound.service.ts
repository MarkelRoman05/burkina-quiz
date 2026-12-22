import { Injectable, signal } from '@angular/core';

const MUTE_KEY = 'burkina_quiz_muted';

@Injectable({ providedIn: 'root' })
export class SoundService {
  private audioCtx: AudioContext | null = null;
  readonly muted = signal<boolean>(localStorage.getItem(MUTE_KEY) === '1');

  toggleMute(): void {
    const next = !this.muted();
    this.muted.set(next);
    localStorage.setItem(MUTE_KEY, next ? '1' : '0');
    if (!next) this.playClick();
  }

  private getCtx(): AudioContext | null {
    if (this.muted()) return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.audioCtx) {
      this.audioCtx = new AudioCtx();
    }
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume().catch(() => undefined);
    }
    return this.audioCtx;
  }

  private playTone(freq: number, duration: number, type: OscillatorType = 'sine', gainVal = 0.12, delay = 0): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playClick(): void {
    this.playTone(520, 0.06, 'triangle', 0.09);
  }

  playTick(): void {
    this.playTone(880, 0.05, 'sine', 0.06);
  }

  playCountdownTick(step: number): void {
    const freq = step <= 1 ? 740 : step === 2 ? 587.33 : 493.88;
    this.playTone(freq, 0.14, 'triangle', 0.12);
  }

  playTransition(): void {
    this.playTone(440, 0.08, 'triangle', 0.09, 0);
    this.playTone(659.25, 0.12, 'triangle', 0.11, 0.06);
  }

  playPowerup(): void {
    this.playTone(523.25, 0.09, 'triangle', 0.12, 0);
    this.playTone(659.25, 0.09, 'triangle', 0.12, 0.07);
    this.playTone(783.99, 0.14, 'triangle', 0.13, 0.14);
  }

  playCorrect(): void {
    this.playTone(523.25, 0.12, 'triangle', 0.12, 0);
    this.playTone(659.25, 0.12, 'triangle', 0.12, 0.08);
    this.playTone(783.99, 0.22, 'triangle', 0.14, 0.16);
  }

  playWrong(): void {
    this.playTone(240, 0.16, 'sawtooth', 0.07, 0);
    this.playTone(185, 0.26, 'sawtooth', 0.07, 0.12);
  }

  playVictory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this.playTone(n, i === 3 ? 0.35 : 0.11, 'triangle', 0.13, i * 0.09));
  }
}
