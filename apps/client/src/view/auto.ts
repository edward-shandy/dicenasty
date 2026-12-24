import type { PlayerId } from '@dicenasty/engine';
import { el } from './dom';
import { ICON } from './icons';
import { say } from '../i18n';

/** How long a person may leave a decision untouched before auto play takes over, and how long before that it warns. */
export const IDLE_MS = 30_000;
export const WARN_MS = 10_000;

/** Counts how long nobody has touched the game. Pure apart from `listen`, so it can be tested with made-up times. */
export class IdleWatch {
  private since = 0;
  private x = -1;
  private y = -1;

  touch(now: number): void {
    this.since = now;
  }

  /** 'play' while there is time, seconds left while warning, 'auto' once time is up. */
  check(now: number): 'play' | 'auto' | number {
    const left = IDLE_MS - (now - this.since);
    if (left <= 0) return 'auto';
    return left <= WARN_MS ? Math.ceil(left / 1000) : 'play';
  }

  listen(signal: AbortSignal): void {
    const seen = () => this.touch(performance.now());
    for (const type of ['pointerdown', 'keydown', 'wheel', 'touchmove'] as const) addEventListener(type, seen, { signal, passive: true, capture: true });
    addEventListener(
      'pointermove',
      (e) => {
        // Browsers repeat a move when the page changes under a still mouse; only a real one counts.
        if (e.screenX === this.x && e.screenY === this.y) return;
        this.x = e.screenX;
        this.y = e.screenY;
        seen();
      },
      { signal, passive: true, capture: true },
    );
  }
}

/** The card where the roll button was, while auto play has the seat, and the warning just before. */
export class AutoPanel {
  readonly card = el('div', { class: 'auto', role: 'status', hidden: true });
  readonly warning = el('div', { class: 'auto-warn', role: 'alert', hidden: true });
  private readonly count = el('b', { class: 'auto-warn__count num' });

  constructor(private readonly onBack: (id: PlayerId) => void) {
    const here = el('button', { class: 'btn btn--small', type: 'button' }, say("I'm here"));
    // Any touch resets the wait, so the button only has to be there to press.
    this.warning.append(this.count, el('span', { class: 'auto-warn__text' }, say('Still there?'), el('small', {}, say('Auto play is about to take over'))), here);
  }

  /** `alone`: only one person plays at this screen, so there is no need to name them. */
  show(players: { id: PlayerId; name: string }[], alone: boolean): void {
    this.card.hidden = !players.length;
    if (!players.length) return;
    const icon = el('span', { class: 'auto__icon', 'aria-hidden': 'true' });
    icon.innerHTML = ICON.robot;
    this.card.replaceChildren(
      icon,
      el('strong', { class: 'auto__title' }, say('Auto play')),
      el('span', { class: 'auto__text' }, alone ? say('A bot is taking your turns') : say('A bot is taking these turns')),
      ...players.map((p) => {
        const b = el('button', { class: 'btn btn--small auto__back', type: 'button' }, alone ? say("I'm back") : say`${p.name} is back`);
        b.addEventListener('click', () => this.onBack(p.id));
        return b;
      }),
    );
  }

  warn(seconds: number | null): void {
    this.warning.hidden = seconds === null;
    if (seconds !== null) this.count.textContent = String(seconds);
  }
}
