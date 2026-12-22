import { downloaded } from '../three/downloads';
import type { Theme } from '../three/theme';
import { el } from './dom';

const NAMES: Record<Theme, string> = {
  nusantara: 'Nusantara',
  sakura: 'Sakura Bay',
  mediterranean: 'Olive Coast',
  alpine: 'Alpine Lake',
  volcano: 'Ember Isle',
};

/** Rendered by tools/blender/voyage: the sea with the island, and the boat on its own so it can rock on the waves. */
const files = import.meta.glob<string>('../assets/voyage/*.webp', { eager: true, query: '?url', import: 'default' });
const TALL = '(max-aspect-ratio: 1/1)';
const fileUrl = (theme: Theme, tall: boolean, boat: boolean): string =>
  files[`../assets/voyage/${theme}-${tall ? 'tall' : 'wide'}${boat ? '-boat' : ''}.webp`];

export function preloadPicture(theme: Theme): void {
  for (const boat of [false, true]) new Image().src = fileUrl(theme, matchMedia(TALL).matches, boat);
}

/** One layer of the scene, in the shape that suits the screen, also after the phone is turned. */
function layer(theme: Theme, boat: boolean): { picture: HTMLElement; img: HTMLImageElement } {
  const img = el('img', { alt: '' });
  const picture = el('picture', { class: `voyage__${boat ? 'boat' : 'scene'}` }, el('source', { media: TALL, srcset: fileUrl(theme, true, boat) }), img);
  // Only now: Safari starts on the wide file at once when the image isn't in its <picture> yet.
  img.src = fileUrl(theme, false, boat);
  return { img, picture };
}

/** Little things in the air and on the water; the style sheet gives each one its place and pace from `--i`. */
const specks = (kind: string, count: number): HTMLElement[] =>
  Array.from({ length: count }, (_, i) => el('i', { class: `voyage__${kind}`, style: `--i:${i};--r:${((i * 0.618) % 1).toFixed(3)}` }));

const TIPS = [
  'Own every country of one colour and all their rents go up.',
  'Hold ROLL and let go over ODD or EVEN to nudge the dice.',
  'Collect all four Wonders and you win on the spot.',
  'Each lap past START unlocks one more building level.',
  'Tap any tile on the board to see its rents.',
];
const TIP_MS = 4_000;

/** Three.js and the board code, roughly, as they come over the network. */
const CODE_BYTES = 230_000;

/** The loading screen: the crew sails to the match's island, a little closer as the download goes on. */
export class Voyage {
  private readonly root: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly percent: HTMLElement;
  private readonly files: string[];
  private readonly timer: number;
  private readonly startedAt = performance.now();
  private code = 0;
  private shown = 0;
  private ended = false;

  constructor(theme: Theme) {
    this.files = ['world/frame.glb', `world/${theme}.glb`, ...['pyramids', 'machu-picchu', 'great-wall', 'moai'].map((w) => `wonders/${w}.glb`)];
    this.bar = el('div', { class: 'voyage__bar', role: 'progressbar', 'aria-label': 'Loading the match', 'aria-valuemin': 0, 'aria-valuemax': 100 }, el('i'), el('b'));
    this.percent = el('span', { class: 'voyage__percent', 'aria-hidden': 'true' });
    const tip = el('span');
    const scene = layer(theme, false);
    const boat = layer(theme, true);
    this.root = el(
      'div',
      { class: 'voyage', 'data-theme': theme },
      el('div', { class: 'voyage__stage', 'aria-hidden': 'true' }, scene.picture, ...specks('glint', 9), boat.picture),
      el('div', { class: 'voyage__air', 'aria-hidden': 'true' }, ...specks('mote', 14)),
      el('div', { class: 'voyage__head' }, el('p', { class: 'voyage__to' }, 'Setting sail for'), el('h2', { class: 'voyage__name' }, NAMES[theme])),
      el('div', { class: 'voyage__foot' }, el('div', { class: 'voyage__progress' }, this.bar, this.percent), el('p', { class: 'voyage__tip' }, el('b', {}, 'Tip'), tip)),
    );
    // The boat never shows without its sea. Until both are here the sky and sea colours of the theme stand in.
    const show = (): void => void (scene.img.complete && boat.img.complete && this.root.classList.add('voyage--painted'));
    for (const { img } of [scene, boat]) img.addEventListener('load', show);
    show();
    const firstTip = Math.floor(Math.random() * TIPS.length);
    const tick = (): void => {
      const { bytes, total } = downloaded(this.files);
      // The browser doesn't say how far the code is, so until it's here its share fills up ever more slowly.
      const code = this.code || CODE_BYTES * 0.9 * (1 - Math.exp((this.startedAt - performance.now()) / 1_800));
      this.show((code + bytes) / (CODE_BYTES + total));
      const text = TIPS[(firstTip + Math.floor((performance.now() - this.startedAt) / TIP_MS)) % TIPS.length];
      if (tip.textContent !== text) tip.textContent = text;
    };
    tick();
    this.timer = window.setInterval(tick, 120);
    document.body.append(this.root);
  }

  codeIsHere(): void {
    this.code = CODE_BYTES;
  }

  /**
   * Settles when it's time to start without the files still missing: after `patience` ms, or up to half as long
   * again when the pace so far says they're nearly here.
   */
  async impatience(patience: number): Promise<void> {
    for (;;) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      const waited = performance.now() - this.startedAt;
      const left = waited * (1 / Math.max(this.shown, 0.01) - 1);
      if (this.ended || waited > patience * 1.5 || (waited > patience && waited + left > patience * 1.5)) return;
    }
  }

  private show(part: number): void {
    // Never backwards, whatever the files report.
    this.shown = Math.max(this.shown, Math.min(1, part));
    this.root.style.setProperty('--p', this.shown.toFixed(3));
    const percent = Math.round(this.shown * 100);
    this.bar.setAttribute('aria-valuenow', String(percent));
    this.percent.textContent = `${percent}%`;
  }

  /** Call once the board is on the page: the screen gives way to it. */
  end(): void {
    if (this.ended) return;
    this.ended = true;
    clearInterval(this.timer);
    // A trip this short never became visible.
    if (performance.now() - this.startedAt < 300) return this.root.remove();
    this.show(1);
    this.root.classList.add('voyage--there');
    setTimeout(() => this.root.remove(), 600);
  }
}
