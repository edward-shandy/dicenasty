import type { CharacterId, PlayerId } from '@dicenasty/engine';
import { EMOTES } from '@dicenasty/room';
import type { Emote } from '@dicenasty/room';
import { el } from './dom';
import { EMOTE_TEXT, face } from './feelings';
import { say } from '../i18n';

const STAY_MS = 2_600;

/** Your own card opens six faces to pull; everyone's faces pop up beside their cards. */
export class Emotes {
  private wheel: HTMLElement | null = null;
  private readonly bubbles = new Map<PlayerId, HTMLElement>();

  constructor(
    private readonly host: HTMLElement,
    private readonly who: CharacterId,
    private readonly send: (emote: Emote) => void,
  ) {}

  get open(): boolean {
    return !!this.wheel;
  }

  toggle(card: HTMLElement): void {
    if (this.wheel) return this.close();
    const wheel = el(
      'div',
      { class: 'emotes', role: 'dialog', 'aria-label': say('Send an emote') },
      ...EMOTES.map((e) => {
        const b = el('button', { class: 'emotes__item', type: 'button', 'aria-label': EMOTE_TEXT[e] }, face(this.who, e), el('span', { 'aria-hidden': 'true' }, EMOTE_TEXT[e]));
        b.addEventListener('click', () => {
          this.close();
          this.send(e);
        });
        return b;
      }),
    );
    this.wheel = wheel;
    this.host.append(wheel);
    place(wheel, card);
    document.addEventListener('pointerdown', this.outside, true);
    document.addEventListener('keydown', this.escape);
    (wheel.firstElementChild as HTMLElement).focus({ preventScroll: true });
  }

  close(): void {
    this.wheel?.remove();
    this.wheel = null;
    document.removeEventListener('pointerdown', this.outside, true);
    document.removeEventListener('keydown', this.escape);
  }

  /** Someone pulls a face. A newer one takes the place of their last. */
  show(id: PlayerId, name: string, who: CharacterId, emote: Emote, card: HTMLElement): void {
    this.bubbles.get(id)?.remove();
    const bubble = el('div', { class: 'emote', role: 'status', 'aria-label': `${name}: ${EMOTE_TEXT[emote]}` }, face(who, emote), el('b', { 'aria-hidden': 'true' }, EMOTE_TEXT[emote]));
    this.bubbles.set(id, bubble);
    this.host.append(bubble);
    place(bubble, card);
    this.clear(bubble, card);
    setTimeout(() => {
      bubble.remove();
      if (this.bubbles.get(id) === bubble) this.bubbles.delete(id);
    }, STAY_MS);
  }

  /** Keeps a bubble at the top of the screen off the prompt, and off the faces others are pulling. */
  private clear(bubble: HTMLElement, card: HTMLElement): void {
    const { top, height } = card.getBoundingClientRect();
    if (top + height / 2 > window.innerHeight / 2) return;
    // Measured without the bubbles' own animation, which starts them small.
    const box = (el: HTMLElement) => ({ left: el.offsetLeft, top: el.offsetTop, right: el.offsetLeft + el.offsetWidth, bottom: el.offsetTop + el.offsetHeight });
    const taken = [
      ...[...document.querySelectorAll('.team-score, .hud__top')].map((el) => el.getBoundingClientRect()),
      ...[...this.bubbles.values()].filter((b) => b !== bubble).map(box),
    ].sort((a, b) => a.top - b.top);
    for (const o of taken) {
      const b = box(bubble);
      if (b.left < o.right && b.right > o.left && b.top < o.bottom && b.bottom > o.top) bubble.style.top = `${Math.round(o.bottom) + 8}px`;
    }
  }

  private readonly outside = (e: Event): void => {
    const at = e.target as HTMLElement;
    // The card's own button closes it by itself.
    if (!this.wheel?.contains(at) && !at.closest('.player__say')) this.close();
  };

  private readonly escape = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') this.close();
  };
}

/** Puts a box beside a card, on the side with more room, and keeps it on the screen. */
function place(box: HTMLElement, card: HTMLElement): void {
  const c = card.getBoundingClientRect();
  const { offsetWidth: w, offsetHeight: h } = box;
  const [vw, vh] = [document.documentElement.clientWidth, window.innerHeight];
  const below = c.top + c.height / 2 < vh / 2;
  // Beside the card when there is room for it, otherwise over or under.
  const beside = Math.max(c.left, vw - c.right) > w + 16 && vh < 560;
  const x = beside ? (c.left > vw - c.right ? c.left - w - 8 : c.right + 8) : c.left + c.width / 2 - w / 2;
  const y = beside ? c.top + c.height / 2 - h / 2 : below ? c.bottom + 8 : c.top - h - 8;
  box.style.left = `${Math.min(Math.max(8, x), vw - w - 8)}px`;
  box.style.top = `${Math.min(Math.max(8, y), vh - h - 8)}px`;
  box.style.setProperty('--from', below ? '-14px' : '14px');
}
