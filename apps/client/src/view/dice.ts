import type { DieId, Parity } from '@dicenasty/engine';
import { el, reducedMotion, sleep } from './dom';
import { say } from '../i18n';

const PIPS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

export class DiceView {
  readonly el: HTMLElement;
  private readonly dice: HTMLElement[];

  constructor() {
    this.dice = [this.makeDie(), this.makeDie()];
    this.el = el('div', { class: 'dice', 'aria-live': 'polite' }, ...this.dice);
    this.show([5, 2]);
  }

  private makeDie(): HTMLElement {
    const die = el('div', { class: 'die', role: 'img' });
    for (let i = 0; i < 9; i++) die.append(el('span'));
    return die;
  }

  private face(die: HTMLElement, value: number): void {
    [...die.children].forEach((pip, i) => pip.classList.toggle('on', PIPS[value].includes(i)));
    die.setAttribute('aria-label', String(value));
  }

  show(values: [number, number]): void {
    this.dice.forEach((die, i) => this.face(die, values[i]));
  }

  async roll(values: [number, number], kind: DieId = 'ivory'): Promise<void> {
    this.el.dataset.die = kind;
    const ms = reducedMotion() ? 60 : 650;
    this.dice.forEach((d) => d.classList.add('is-rolling'));
    const spin = setInterval(() => this.dice.forEach((d) => this.face(d, 1 + Math.floor(Math.random() * 6))), 70);
    await sleep(ms);
    clearInterval(spin);
    this.dice.forEach((d) => d.classList.remove('is-rolling'));
    this.show(values);
    await sleep(reducedMotion() ? 30 : 250);
  }
}

const DICE_ICON =
  '<svg viewBox="0 0 48 34"><g stroke="#1d2b4f" stroke-width="2.6"><rect x="2" y="7" width="22" height="22" rx="6" fill="#fff" transform="rotate(-14 13 18)"/><rect x="24" y="4" width="22" height="22" rx="6" fill="#fff" transform="rotate(12 35 15)"/></g><g fill="#1d2b4f"><circle cx="9" cy="14" r="2.3"/><circle cx="13" cy="18" r="2.4" fill="#e3001b"/><circle cx="17" cy="22" r="2.3"/><circle cx="31" cy="10" r="2.3"/><circle cx="39" cy="12" r="2.3"/><circle cx="31" cy="18" r="2.3"/><circle cx="39" cy="20" r="2.3"/></g></svg>';

const SVG_NS = 'http://www.w3.org/2000/svg';
/** Dial geometry in SVG units: the arc's centre sits on the button's centre. */
const DIAL = { w: 220, cx: 110, cy: 114, r: 80 };

const svg = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] => {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
};

/** A point on the dial for gauge position `x` (0 = far left, 1 = far right, over the top). */
const dialPoint = (x: number, r = DIAL.r): [number, number] => {
  const a = Math.PI * (1 - x);
  return [DIAL.cx + r * Math.cos(a), DIAL.cy - r * Math.sin(a)];
};

const arcPath = (from: number, to: number, r = DIAL.r): string => {
  const [x1, y1] = dialPoint(from, r);
  const [x2, y2] = dialPoint(to, r);
  return `M${x1.toFixed(2)} ${y1.toFixed(2)} A${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
};

const SWEEP_MS = 1_100;
/** The track is a rainbow cut into this many levels, red at the far left to violet at the far right. */
const LEVELS = 12;
const GAP = 0.006;
const ODD_ZONE = [0.12, 0.38];
const EVEN_ZONE = [0.62, 0.88];
const TAP_MS = 170;

/** Needle position (0..1) after holding for `ms`; a triangle wave, so the result needs no animation frames. */
export const gaugeAt = (ms: number): number => {
  const p = (ms % SWEEP_MS) / SWEEP_MS;
  return p < 0.5 ? p * 2 : 2 - p * 2;
};

export function aimAt(ms: number): Parity | undefined {
  if (ms < TAP_MS) return undefined;
  const x = gaugeAt(ms);
  if (x >= ODD_ZONE[0] && x <= ODD_ZONE[1]) return 'odd';
  if (x >= EVEN_ZONE[0] && x <= EVEN_ZONE[1]) return 'even';
  return undefined;
}

/**
 * Round arcade ROLL button under a half-moon dial. Tap to roll, or hold: a needle sweeps the dial and
 * letting go while it points at ODD or EVEN aims the roll.
 */
export class RollControl {
  private readonly over = new AbortController();
  readonly el: HTMLElement;
  readonly button: HTMLButtonElement;
  private readonly dial: SVGSVGElement;
  private readonly needle: SVGGElement;
  private readonly odd: SVGGElement;
  private readonly even: SVGGElement;
  private readonly levels: SVGPathElement[] = [];
  private pressedAt = 0;
  private frame = 0;
  private enabled = false;
  onRoll: (aim?: Parity) => void = () => {};

  constructor() {
    this.dial = svg('svg', { class: 'dial', viewBox: `0 0 ${DIAL.w} ${DIAL.cy + 4}`, 'aria-hidden': 'true' });
    // Each zone is a coloured underline on the rainbow, framed by two bars, with an upright badge on its middle.
    const zone = (kind: 'odd' | 'even', [from, to]: number[], label: string) => {
      const g = svg('g', { class: `dial__zone dial__zone--${kind}` });
      g.append(svg('path', { class: 'dial__band', d: arcPath(from, to, DIAL.r - 12) }));
      for (const edge of [from, to]) {
        const [x1, y1] = dialPoint(edge, DIAL.r - 13);
        const [x2, y2] = dialPoint(edge, DIAL.r + 13);
        g.append(svg('line', { class: 'dial__bar', x1, y1, x2, y2 }));
      }
      const [cx, cy] = dialPoint((from + to) / 2, DIAL.r + 13);
      const badge = svg('g', { class: 'dial__badge', transform: `translate(${cx.toFixed(2)} ${cy.toFixed(2)})` });
      const w = label.length * 11 + 16;
      badge.append(svg('rect', { x: -w / 2, y: -11, width: w, height: 22, rx: 11 }));
      const text = svg('text', { class: 'dial__label', 'text-anchor': 'middle', y: 1 });
      text.textContent = label;
      badge.append(text);
      g.append(badge);
      return g;
    };
    const ticks = svg('g', { class: 'dial__ticks' });
    for (let i = 0; i <= 16; i++) {
      const [x1, y1] = dialPoint(i / 16, DIAL.r + 16);
      const [x2, y2] = dialPoint(i / 16, DIAL.r + (i % 4 === 0 ? 22 : 19));
      ticks.append(svg('line', { x1, y1, x2, y2 }));
    }
    const rainbow = svg('g', { class: 'dial__levels' });
    for (let i = 0; i < LEVELS; i++) {
      const hue = Math.round((i / (LEVELS - 1)) * 285);
      const level = svg('path', { class: 'dial__level', d: arcPath(i / LEVELS + (i ? GAP : 0), (i + 1) / LEVELS - (i < LEVELS - 1 ? GAP : 0)), style: `--hue:${hue}` });
      this.levels.push(level);
      rainbow.append(level);
    }
    this.odd = zone('odd', ODD_ZONE, say('ODD'));
    this.even = zone('even', EVEN_ZONE, say('EVEN'));
    this.needle = svg('g', { class: 'dial__needle' });
    // A slim marker that rides the track, wide end on the bezel and tip toward the button.
    const out = DIAL.cy - DIAL.r - 19;
    this.needle.append(svg('path', { d: `M${DIAL.cx - 6} ${out} L${DIAL.cx + 6} ${out} L${DIAL.cx + 2} ${DIAL.cy - DIAL.r + 15} L${DIAL.cx - 2} ${DIAL.cy - DIAL.r + 15} Z` }));
    this.dial.append(
      svg('path', { class: 'dial__rim', d: arcPath(0, 1, DIAL.r + 8) }),
      svg('path', { class: 'dial__bezel', d: arcPath(0, 1, DIAL.r + 8) }),
      svg('path', { class: 'dial__edge', d: arcPath(0, 1) }),
      svg('path', { class: 'dial__track', d: arcPath(0, 1) }),
      rainbow,
      ticks,
      // Badges sit above the needle, so the zone it points at is never hidden by it.
      this.needle,
      this.odd,
      this.even,
    );

    const icon = el('span', { class: 'roll__icon', 'aria-hidden': 'true' });
    icon.innerHTML = DICE_ICON;
    this.button = el('button', { class: 'roll__button', type: 'button', 'aria-label': say('Roll the dice') }, icon, el('span', { class: ['roll__label', say('ROLL').length > 4 && 'is-long'] }, say('ROLL')));
    this.el = el(
      'div',
      { class: 'roll' },
      this.dial,
      el('div', { class: 'roll__well' }, this.button),
      el('div', { class: 'roll__hint' }, say('Tap to roll · hold and let go on ODD or EVEN to aim')),
    );
    this.button.addEventListener('pointerdown', (e) => {
      this.button.setPointerCapture(e.pointerId);
      this.press();
    });
    this.button.addEventListener('pointerup', () => this.release());
    // Clicks without a pointer press (screen readers, voice control) roll without aiming.
    this.button.addEventListener('click', (e) => {
      if (e.detail === 0 && this.enabled && !this.pressedAt) this.onRoll();
    });
    this.button.addEventListener('pointercancel', () => this.cancel());
    this.button.addEventListener('keydown', (e) => {
      if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
        e.preventDefault();
        this.press();
      }
    });
    this.button.addEventListener('keyup', (e) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        this.release();
      }
    });
    // Space rolls from anywhere on the board too, with the same hold-to-aim, as long as no popup is open.
    addEventListener('keydown', (e) => {
      if (e.key !== ' ' || e.repeat || !this.enabled || !this.button.isConnected || document.querySelector('.modal')) return;
      const target = e.target as HTMLElement;
      if (target !== document.body && !target.closest('.stage3d, .board')) return;
      e.preventDefault();
      this.focus();
      this.press();
    }, { signal: this.over.signal });
    this.setEnabled(false);
  }

  /** Stops listening to the space bar; without this the page would hold on to every finished game. */
  dispose(): void {
    this.over.abort();
    this.setEnabled(false);
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    this.button.disabled = !on;
    this.el.style.visibility = on ? 'visible' : 'hidden';
    if (!on) this.cancel();
  }

  /** Someone is holding the button to aim. */
  get holding(): boolean {
    return this.pressedAt > 0;
  }

  /** The share of the time to roll that is left, as a ring around the button; null without a clock. */
  setClock(left: number | null): void {
    this.el.classList.toggle('has-clock', left !== null);
    if (left === null) return;
    this.el.style.setProperty('--left', left.toFixed(3));
    this.el.classList.toggle('is-late', left <= 0.25);
  }

  focus(): void {
    this.button.focus({ preventScroll: true });
  }

  private press(): void {
    if (!this.enabled || this.pressedAt) return;
    this.pressedAt = performance.now();
    this.el.classList.add('is-holding');
    const tick = () => {
      const held = performance.now() - this.pressedAt;
      const aim = aimAt(held);
      const x = gaugeAt(held);
      this.needle.style.rotate = `${x * 180 - 90}deg`;
      // Levels light up to the needle, like a power meter filling and draining as it sweeps.
      this.levels.forEach((level, i) => level.classList.toggle('is-lit', i / LEVELS <= x));
      this.odd.classList.toggle('is-hot', aim === 'odd');
      this.even.classList.toggle('is-hot', aim === 'even');
      this.frame = requestAnimationFrame(tick);
    };
    tick();
  }

  private release(): void {
    if (!this.pressedAt) return;
    const aim = aimAt(performance.now() - this.pressedAt);
    this.cancel();
    this.onRoll(aim);
  }

  private cancel(): void {
    this.pressedAt = 0;
    cancelAnimationFrame(this.frame);
    this.el.classList.remove('is-holding');
    this.levels.forEach((level) => level.classList.remove('is-lit'));
    this.odd.classList.remove('is-hot');
    this.even.classList.remove('is-hot');
  }
}
