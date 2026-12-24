import type { BoardRenderer } from './renderer';
import { el } from './dom';
import { say } from '../i18n';

const OFF_KEY = 'dicenasty:pulse-off';
const TICK_MS = 1_000;

/** An online room, as far as the readout is concerned. */
export interface Line {
  /** Round trip to the game server in ms, or null while nothing has come back yet. */
  readonly ping: number | null;
  /** Asks the server for a sign of life; the answer updates `ping`. */
  probe(): void;
}

export type Health = 'good' | 'fair' | 'poor';

/** A dice game takes its time: only well past 150 ms does a move start to feel late. */
export const pingHealth = (ms: number): Health => (ms < 150 ? 'good' : ms < 350 ? 'fair' : 'poor');
export const fpsHealth = (fps: number): Health => (fps >= 50 ? 'good' : fps >= 30 ? 'fair' : 'poor');

/** Frames per second between two readings of a frame counter. */
export const rate = (frames: number, ms: number): number => (ms > 0 ? Math.round((frames * 1_000) / ms) : 0);

/** The small readout by the round buttons: ping in an online room, frame rate over a 3D board. */
export class Pulse {
  readonly el = el('div', { class: 'pulse', hidden: true });
  private readonly ping = el('span', { class: 'pulse__row' });
  private readonly fps = el('span', { class: 'pulse__row' });
  private board: BoardRenderer | null = null;
  private line: Line | null = null;
  private seen = { frames: 0, at: 0 };
  private timer = 0;

  constructor() {
    this.el.append(this.ping, this.fps);
    document.addEventListener('visibilitychange', () => this.restart());
  }

  get on(): boolean {
    return localStorage.getItem(OFF_KEY) !== '1';
  }

  setOn(on: boolean): void {
    localStorage.setItem(OFF_KEY, on ? '0' : '1');
    this.restart();
  }

  /** What is on screen now; with neither a board nor a room there is nothing to measure. */
  watch(board: BoardRenderer | null, line: Line | null): void {
    this.board = board?.frames === undefined ? null : board;
    this.line = line;
    this.restart();
  }

  private restart(): void {
    clearInterval(this.timer);
    this.el.hidden = !this.on || (!this.board && !this.line);
    if (this.el.hidden || document.hidden) return;
    this.seen = { frames: this.board?.frames ?? 0, at: performance.now() };
    this.show(this.fps, null, 'FPS', 'good');
    this.fps.hidden = !this.board;
    this.ping.hidden = !this.line;
    this.showPing();
    this.line?.probe();
    this.timer = window.setInterval(() => this.tick(), TICK_MS);
  }

  private tick(): void {
    if (this.board) {
      const now = performance.now();
      const frames = this.board.frames ?? 0;
      const fps = rate(frames - this.seen.frames, now - this.seen.at);
      this.seen = { frames, at: now };
      this.show(this.fps, fps, 'FPS', fpsHealth(fps));
    }
    this.showPing();
    this.line?.probe();
  }

  private showPing(): void {
    const ms = this.line?.ping ?? null;
    this.show(this.ping, ms, 'ms', ms === null ? 'poor' : pingHealth(ms));
  }

  private show(row: HTMLElement, value: number | null, unit: string, health: Health): void {
    row.dataset.health = health;
    row.title = unit === 'ms' ? say('Ping: round trip to the game server') : say('Frames drawn per second');
    row.replaceChildren(el('b', { class: 'num' }, value === null ? '–' : String(value)), unit);
  }
}
