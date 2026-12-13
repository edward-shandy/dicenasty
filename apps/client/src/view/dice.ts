import type { Parity } from '@dicenasty/engine';
import { el, reducedMotion, sleep } from './dom';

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

  async roll(values: [number, number]): Promise<void> {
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

const SWEEP_MS = 1_100;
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

/** Roll button with the hold-to-aim gauge. Tap to roll, or hold and release over ODD or EVEN. */
export class RollControl {
  readonly el: HTMLElement;
  readonly button: HTMLButtonElement;
  private readonly gauge: HTMLElement;
  private readonly needle: HTMLElement;
  private pressedAt = 0;
  private frame = 0;
  private enabled = false;
  onRoll: (aim?: Parity) => void = () => {};

  constructor() {
    this.button = el('button', { class: 'btn btn--gold roll__button', type: 'button' }, 'ROLL');
    this.needle = el('div', { class: 'gauge__needle' });
    this.gauge = el(
      'div',
      { class: 'gauge', 'aria-hidden': 'true' },
      el('div', { class: 'gauge__zone gauge__zone--odd' }, 'ODD'),
      el('div', { class: 'gauge__zone gauge__zone--even' }, 'EVEN'),
      this.needle,
    );
    this.el = el('div', { class: 'roll' }, this.button, this.gauge, el('div', { class: 'roll__hint' }, 'Tap to roll · hold and release on ODD or EVEN to aim'));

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
    this.setEnabled(false);
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    this.button.disabled = !on;
    this.el.style.visibility = on ? 'visible' : 'hidden';
    if (!on) this.cancel();
  }

  focus(): void {
    this.button.focus({ preventScroll: true });
  }

  private press(): void {
    if (!this.enabled || this.pressedAt) return;
    this.pressedAt = performance.now();
    this.gauge.classList.add('is-active');
    const tick = () => {
      this.needle.style.left = `${gaugeAt(performance.now() - this.pressedAt) * 100}%`;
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
    this.gauge.classList.remove('is-active');
  }
}
