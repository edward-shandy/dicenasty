import { downloaded } from '../three/downloads';
import type { Mood, Theme } from '../three/theme';
import { el, scaled } from './dom';
import { say } from '../i18n';

export const WORLD_NAME: Record<Theme, string> = {
  nusantara: 'Nusantara',
  sakura: 'Sakura Bay',
  mediterranean: 'Olive Coast',
  alpine: 'Alpine Lake',
  volcano: 'Ember Isle',
};

export const MOOD_NAME: Record<Mood, string> = { day: '', sunset: say(' at sunset'), night: say(' by night') };

/** Rendered by tools/blender/voyage: the sea with the island, and the boat on its own so it can rock on the waves. */
const files = import.meta.glob<string>('../assets/voyage/*.webp', { eager: true, query: '?url', import: 'default' });
const TALL = '(max-aspect-ratio: 1/1)';
const fileUrl = (theme: Theme, tall: boolean, boat: boolean): string =>
  files[`../assets/voyage/${theme}-${tall ? 'tall' : 'wide'}${boat ? '-boat' : ''}.webp`];

export function preloadPicture(theme: Theme): void {
  for (const boat of [false, true]) new Image().src = fileUrl(theme, matchMedia(TALL).matches, boat);
}

/** The sea and island of a theme as one filled picture, for the pages before the match. */
export const backdrop = (theme: Theme, mood: Mood): HTMLElement => {
  const { picture, ready } = layer(theme, mood, false);
  void ready.then(() => picture.classList.add('is-ready'));
  return picture;
};

/** The pictures are rendered by day; these colours turn them to sunset, or to a night with lights on the shore. */
const WASH: Record<Exclude<Mood, 'day'>, { sky: [number, string][]; glow: { x: number; y: number; rx: number; ry: number; color: string } }> = {
  sunset: { sky: [[0, '#ffb48a'], [0.45, '#ffd2a0'], [0.62, '#ff9f7a'], [1, '#7a5a9a']], glow: { x: 0.6, y: 0.48, rx: 0.6, ry: 0.4, color: '255 170 80 / 0.4' } },
  night: { sky: [[0, '#26387a'], [0.48, '#5b74bd'], [0.74, '#5876b8'], [1, '#1c3070']], glow: { x: 0.6, y: 0.5, rx: 0.46, ry: 0.11, color: '255 176 84 / 0.42' } },
};

/** Where the boat's picture lies in the scene, in shares of its width and height; the style sheet places it the same. */
const BOAT_AT = { wide: { x: 0.005, y: 0.5667, w: 0.5144 }, tall: { x: 0.0111, y: 0.6129, w: 0.8567 } };

/**
 * Paints the picture, with the hour in it, once. Laying the colours over it with blend modes made the browser mix the
 * whole screen again for every frame the boat moved, and a plain image is drawn anew each time its size settles,
 * which held up the scene for a quarter of a second.
 */
function paint(canvas: HTMLCanvasElement, img: HTMLImageElement, mood: Mood, boat: boolean): void {
  const { naturalWidth: w, naturalHeight: h } = img;
  const c = canvas.getContext('2d');
  if (!c || !w) return;
  canvas.width = w;
  canvas.height = h;
  c.drawImage(img, 0, 0);
  if (mood === 'day') return;
  // The colours belong to the whole scene, so the boat gets the part it sits in.
  const tall = img.currentSrc.includes('-tall');
  const at = boat ? BOAT_AT[tall ? 'tall' : 'wide'] : { x: 0, y: 0, w: 1 };
  const W = w / at.w;
  const H = boat ? (tall ? (W * 17) / 9 : (W * 9) / 16) : h;
  c.translate(-at.x * W, -at.y * H);
  const { sky, glow } = WASH[mood];
  const wash = c.createLinearGradient(0, 0, 0, H);
  for (const [stop, color] of sky) wash.addColorStop(stop, color);
  c.globalCompositeOperation = 'multiply';
  c.fillStyle = wash;
  c.fillRect(0, 0, W, H);
  c.globalCompositeOperation = 'screen';
  c.translate(glow.x * W, glow.y * H);
  c.scale(glow.rx * W, glow.ry * H);
  const light = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  light.addColorStop(0, `rgb(${glow.color})`);
  light.addColorStop(1, `rgb(${glow.color.replace(/\/.*/, '/ 0')})`);
  c.fillStyle = light;
  c.fillRect(-1, -1, 2, 2);
  c.resetTransform();
  // Both passes also coloured the clear ground around the boat.
  c.globalCompositeOperation = 'destination-in';
  c.drawImage(img, 0, 0);
}

/** One layer of the scene at its hour, in the shape that suits the screen, also after the phone is turned. */
function layer(theme: Theme, mood: Mood, boat: boolean): { picture: HTMLElement; ready: Promise<void> } {
  const img = el('img', { alt: '' });
  const picture = el('picture', { class: `voyage__${boat ? 'boat' : 'scene'}` }, el('source', { media: TALL, srcset: fileUrl(theme, true, boat) }), img);
  const canvas = el('canvas');
  picture.append(canvas);
  const ready = new Promise<void>((resolve) =>
    img.addEventListener('load', async () => {
      // Decoded before it shows, or the first frame with it would stall.
      await img.decode().catch(() => {});
      paint(canvas, img, mood, boat);
      resolve();
    }),
  );
  // Only now: Safari starts on the wide file at once when the image isn't in its <picture> yet.
  img.src = fileUrl(theme, false, boat);
  return { picture, ready };
}

/** Little things in the air and on the water; the style sheet gives each one its place and pace from `--i`. */
const specks = (kind: string, count: number): HTMLElement[] =>
  Array.from({ length: count }, (_, i) => el('i', { class: `voyage__${kind}`, style: `--i:${i};--r:${((i * 0.618) % 1).toFixed(3)}` }));

/** The crew's boat rocking in front of an island, with what drifts through the air there. */
export function seascape(theme: Theme, mood: Mood): { stage: HTMLElement; air: HTMLElement; ready: Promise<unknown> } {
  const scene = layer(theme, mood, false);
  const boat = layer(theme, mood, true);
  return {
    stage: el('div', { class: 'voyage__stage', 'aria-hidden': 'true' }, scene.picture, ...specks('glint', 9), boat.picture),
    air: air(),
    ready: Promise.all([scene.ready, boat.ready]),
  };
}

/** Petals, snow, embers or sunlit pollen, by the `data-theme` of the `.voyage` around it. */
export const air = (): HTMLElement => el('div', { class: 'voyage__air', 'aria-hidden': 'true' }, ...specks('mote', 14));

const TIPS = [
  say('Own every country of one colour and all their rents go up.'),
  say('Hold ROLL and let go over ODD or EVEN to nudge the dice.'),
  say('Every Wonder you buy makes your others grow. Own all four and you win on the spot.'),
  say('Each lap past START unlocks one more building level.'),
  say('Tap any tile on the board to see its rents.'),
];
const TIP_MS = 4_000;

/** From empty to full the bar never takes less than this, however fast one jump in the download was. */
const FILL_MS = 700;
/** How long the page before stays while the picture loads; after this the plain sky and sea show in its place. */
const PICTURE_MS = 600;

/** The fade of `.voyage` in the style sheet, and a little more. */
const OPEN_MS = 340;

/** How long the loading screen may cover a board that is still busy with its first frames. */
const FIRST_FRAMES_MS = 1_500;

/** A full bar stays for a moment, so the eye catches it. */
const FULL_MS = 400;

/**
 * How far the bar may be after a share `t` (0..1) of the least time the screen shows: always onward, at an uneven
 * pace like a real trip. Files from the cache are there at once, and without this the bar would start almost full.
 */
export const pace = (t: number): number => (t >= 1 ? 1 : t - 0.045 * Math.sin(t * Math.PI * 4));

/** The next position of the bar: toward what has arrived, no further than the pace allows, and never in a jump or backwards. */
export function advance(shown: number, arrived: number, waited: number, least: number, dt: number): number {
  const goal = Math.min(arrived, pace(waited / least));
  return Math.max(shown, Math.min(goal, shown + dt / FILL_MS));
}

/** Three.js and the board code, roughly, as they come over the network. */
const CODE_BYTES = 230_000;

/** The loading screen: the crew sails to the match's island, a little closer as the download goes on. */
export class Voyage {
  private readonly root: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly percent: HTMLElement;
  private readonly stage: HTMLElement;
  private readonly progress: HTMLElement;
  private readonly files: string[];
  private readonly timer: number;
  /** Settles once the screen has faded in. Heavy work before that would make the fade stutter. */
  readonly opened: Promise<void>;
  private readonly startedAt = performance.now();
  private code = 0;
  /** Share that has really arrived, and the share the bar shows. */
  private arrived = 0;
  private shown = 0;
  private lastTick = this.startedAt;
  private ready = false;
  private full: () => void = () => {};
  private ended = false;

  /** `least`: the screen shows at least this long (ms), also when everything is there already. */
  constructor(
    theme: Theme,
    mood: Mood,
    private readonly least: number,
  ) {
    this.files = ['world/frame.glb', `world/${theme}.glb`];
    this.bar = el('div', { class: 'voyage__bar', role: 'progressbar', 'aria-label': say('Loading the match'), 'aria-valuemin': 0, 'aria-valuemax': 100 }, el('i'), el('b'));
    this.percent = el('span', { class: 'voyage__percent', 'aria-hidden': 'true' });
    const tip = el('span');
    const sea = seascape(theme, mood);
    this.stage = sea.stage;
    this.progress = el('div', { class: 'voyage__progress' }, this.bar, this.percent);
    this.root = el(
      'div',
      { class: 'voyage', 'data-theme': theme, 'data-mood': mood },
      this.stage,
      sea.air,
      el('div', { class: 'voyage__head' }, el('p', { class: 'voyage__to' }, say('Setting sail for')), el('h2', { class: 'voyage__name' }, WORLD_NAME[theme])),
      el('div', { class: 'voyage__foot' }, this.progress, el('p', { class: 'voyage__tip' }, el('b', {}, say('Tip')), tip)),
    );
    // The boat never shows without its sea, and the screen opens with both on it, so nothing pale flashes in between.
    this.opened = new Promise((resolve) => {
      const open = (how: string): void => {
        this.root.classList.add('voyage--open', how);
        setTimeout(resolve, OPEN_MS);
      };
      const late = setTimeout(() => open('voyage--late'), PICTURE_MS);
      void sea.ready.then(() => {
        clearTimeout(late);
        open('voyage--painted');
      });
    });
    const firstTip = Math.floor(Math.random() * TIPS.length);
    const tick = (): void => {
      const { bytes, total } = downloaded(this.files);
      // The browser doesn't say how far the code is, so until it's here its share fills up ever more slowly.
      const code = this.code || CODE_BYTES * 0.9 * (1 - Math.exp((this.startedAt - performance.now()) / 1_800));
      // The last bit is for unpacking the models, which no byte count shows.
      this.arrived = this.ready ? 1 : Math.min(0.97, (code + bytes) / (CODE_BYTES + total));
      const now = performance.now();
      this.show(advance(this.shown, this.arrived, now - this.startedAt, scaled(this.least), now - this.lastTick));
      this.lastTick = now;
      const text = TIPS[(firstTip + Math.floor((performance.now() - this.startedAt) / TIP_MS)) % TIPS.length];
      if (tip.textContent !== text) tip.textContent = text;
    };
    tick();
    this.timer = window.setInterval(tick, 16);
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
      const left = waited * (1 / Math.max(this.arrived, 0.01) - 1);
      if (this.ended || waited > patience * 1.5 || (waited > patience && waited + left > patience * 1.5)) return;
    }
  }

  /** The match can start: lets the bar run to the end and settles once it is full. */
  arrive(): Promise<void> {
    return new Promise((resolve) => {
      this.full = () => {
        this.full = () => {};
        setTimeout(resolve, scaled(FULL_MS));
      };
      this.ready = true;
      if (this.ended) this.full();
    });
  }

  private show(part: number): void {
    this.shown = part;
    for (const e of [this.stage, this.progress]) e.style.setProperty('--p', part.toFixed(4));
    const percent = `${Math.floor(part * 100)}`;
    if (this.bar.getAttribute('aria-valuenow') !== percent) {
      this.bar.setAttribute('aria-valuenow', percent);
      this.percent.textContent = `${percent}%`;
    }
    if (part >= 1) this.full();
  }

  /**
   * Call once the board is on the page: the screen gives way as soon as the board moves freely. Its first frame
   * takes a while to prepare, and a fade that starts before it would be over by the time anything is drawn.
   */
  async reveal(): Promise<void> {
    const until = performance.now() + scaled(FIRST_FRAMES_MS);
    const frame = () =>
      new Promise<number>((resolve) => {
        // A page in the background draws no frames.
        const timer = setTimeout(() => resolve(performance.now()), 200);
        requestAnimationFrame(() => (clearTimeout(timer), resolve(performance.now())));
      });
    let last = await frame();
    for (let calm = 0; calm < 3 && last < until && !this.ended; ) {
      const now = await frame();
      calm = now - last < 50 ? calm + 1 : 0;
      last = now;
    }
    this.end();
  }

  /** Closes the screen now, also when the match was called off. */
  end(): void {
    if (this.ended) return;
    this.ended = true;
    clearInterval(this.timer);
    this.full();
    this.root.classList.add('voyage--there');
    setTimeout(() => this.root.remove(), 600);
  }
}
