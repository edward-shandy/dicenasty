import { sound } from '../audio/sound';
import { el } from './dom';
import { fullscreenOffered, isFullscreen, onFullscreenChange, toggleFullscreen } from './fullscreen';
import { showHelp } from './help';
import { tips } from './tips';
import type { BoardRenderer } from './renderer';

const svg = (body: string): string => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const ICON = {
  bars: svg('<path class="bar bar--top" d="M4 7h16"/><path class="bar bar--mid" d="M4 12h16"/><path class="bar bar--low" d="M4 17h16"/>'),
  speaker: svg('<path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 9a4 4 0 0 1 0 6m2.5-9a8 8 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
  muted: svg('<path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="m16 9 6 6m0-6-6 6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'),
  plus: svg('<path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>'),
  minus: svg('<path d="M5 12h14" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>'),
  music: svg('<path d="M9 18V6l11-2v12" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="6.5" cy="18" r="2.5" fill="currentColor"/><circle cx="17.5" cy="16" r="2.5" fill="currentColor"/>'),
  bell: svg('<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z" fill="currentColor"/><path d="M10 20a2 2 0 0 0 4 0" fill="none" stroke="currentColor" stroke-width="2"/>'),
  bulb: svg('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>'),
  zoom: svg('<circle cx="10.5" cy="10.5" r="6" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="m15 15 5 5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'),
  expand: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'),
  help: svg('<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5V14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="17.2" r="1.2" fill="currentColor"/>'),
  door: svg('<path d="M14 4H6v16h8M10 12h10m-3-3 3 3-3 3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'),
};

const iconButton = (icon: string, label: string, className = ''): HTMLButtonElement => {
  const b = el('button', { class: ['rail__btn', className], type: 'button', 'aria-label': label, title: label });
  b.innerHTML = icon;
  return b;
};

export interface MenuContext {
  /** The board on screen, for the zoom controls; null on the home, setup and lobby screens. */
  board?: BoardRenderer | null;
  /** What "Leave" means here, or nothing to hide it. */
  leave?: { label: string; run: () => void };
}

/**
 * The round buttons on the screen edge (menu, mute, zoom) and the settings card behind the menu button.
 * It lives outside the app root, so it stays put while screens change underneath.
 */
export class Menu {
  private readonly rail = el('nav', { class: 'rail', 'aria-label': 'Game controls' });
  private readonly card = el('section', { class: 'menu', 'aria-label': 'Menu', hidden: true });
  private readonly toggle = iconButton(ICON.bars, 'Open menu', 'rail__menu');
  private readonly mute = iconButton(ICON.speaker, 'Mute');
  private readonly zoomIn = iconButton(ICON.plus, 'Zoom in');
  private readonly zoomOut = iconButton(ICON.minus, 'Zoom out');
  private readonly zoomGroup = el('div', { class: 'rail__zoom' }, this.zoomIn, this.zoomOut);
  private readonly slider = el('input', { type: 'range', min: '1', max: '2.6', step: '0.01', 'aria-label': 'Zoom' });
  private readonly zoomRow: HTMLElement;
  private readonly leave = el('button', { class: 'menu__item menu__item--danger', type: 'button' });
  private readonly switches: { input: HTMLInputElement; get: () => boolean }[] = [];
  private ctx: MenuContext = {};
  private armed = 0;

  constructor() {
    this.rail.append(this.toggle, this.mute, this.zoomGroup);
    this.toggle.setAttribute('aria-expanded', 'false');
    this.toggle.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setOpen(this.card.hidden);
    });
    this.mute.addEventListener('click', () => sound.toggleMute());
    this.zoomIn.addEventListener('click', () => this.zoomBy(1.25));
    this.zoomOut.addEventListener('click', () => this.zoomBy(0.8));
    this.slider.addEventListener('input', () => this.ctx.board?.setZoom?.(Number(this.slider.value)));

    const zoomMinus = el('button', { class: 'menu__mini', type: 'button', 'aria-label': 'Zoom out' });
    zoomMinus.innerHTML = ICON.minus;
    zoomMinus.addEventListener('click', () => this.zoomBy(0.8));
    const zoomPlus = el('button', { class: 'menu__mini', type: 'button', 'aria-label': 'Zoom in' });
    zoomPlus.innerHTML = ICON.plus;
    zoomPlus.addEventListener('click', () => this.zoomBy(1.25));
    this.zoomRow = el('div', { class: 'menu__row' }, this.icon(ICON.zoom), el('span', { class: 'menu__label' }, 'Zoom'), el('div', { class: 'menu__zoom' }, zoomMinus, this.slider, zoomPlus));

    const fullscreen = el('button', { class: 'menu__item', type: 'button' });
    const syncFullscreen = () => {
      fullscreen.innerHTML = '';
      fullscreen.append(this.icon(ICON.expand), isFullscreen() ? 'Exit full screen' : 'Full screen');
    };
    fullscreen.hidden = !fullscreenOffered();
    fullscreen.addEventListener('click', () => {
      this.setOpen(false);
      void toggleFullscreen();
    });
    onFullscreenChange(syncFullscreen);
    syncFullscreen();

    const help = el('button', { class: 'menu__item', type: 'button' }, this.icon(ICON.help), 'How to play');
    help.addEventListener('click', () => {
      this.setOpen(false);
      showHelp();
    });
    this.leave.addEventListener('click', () => {
      const leave = this.ctx.leave;
      if (!leave) return;
      // Leaving drops the game, so the first tap only asks.
      if (performance.now() - this.armed > 3_000) {
        this.armed = performance.now();
        this.leave.lastChild!.textContent = 'Tap again to leave';
        return;
      }
      this.setOpen(false);
      leave.run();
    });

    this.card.append(
      el(
        'div',
        { class: 'menu__card' },
        el('h2', { class: 'menu__title' }, 'Menu'),
        this.switchRow(ICON.music, 'Music', () => sound.musicOn, () => sound.toggleMusic()),
        this.switchRow(ICON.bell, 'Sound effects', () => sound.sfxOn, () => sound.toggleSfx()),
        this.switchRow(ICON.bulb, 'Tips', () => tips.on, () => tips.setOn(!tips.on)),
        this.zoomRow,
        el('div', { class: 'menu__actions' }, fullscreen, help, this.leave),
      ),
    );

    document.addEventListener('pointerdown', (e) => {
      const target = e.target as Node;
      if (!this.card.hidden && !this.card.contains(target) && !this.toggle.contains(target)) this.setOpen(false);
    });
    addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !this.card.hidden) this.setOpen(false);
      if (!this.ctx.board || (e.target as HTMLElement).closest?.('input, textarea')) return;
      if (e.key === '+' || e.key === '=') this.zoomBy(1.25);
      if (e.key === '-') this.zoomBy(0.8);
    });
    sound.onChange(() => this.sync());
    tips.onChange(() => this.sync());
    document.body.append(this.rail, this.card);
    this.setContext({});
  }

  /** Called on every screen change: shows the zoom buttons only over a zoomable board. */
  setContext(ctx: MenuContext): void {
    this.ctx = ctx;
    const zoomable = !!ctx.board?.setZoom;
    this.zoomGroup.hidden = !zoomable;
    this.zoomRow.hidden = !zoomable;
    document.body.classList.toggle('has-board', zoomable);
    if (ctx.board) ctx.board.onZoom = () => this.sync();
    this.leave.hidden = !ctx.leave;
    this.armed = 0;
    this.sync();
    this.setOpen(false);
  }

  private zoomBy(factor: number): void {
    const board = this.ctx.board;
    if (board?.setZoom) board.setZoom((board.zoom ?? 1) * factor);
  }

  private sync(): void {
    this.mute.innerHTML = sound.muted ? ICON.muted : ICON.speaker;
    this.mute.setAttribute('aria-label', sound.muted ? 'Unmute' : 'Mute');
    this.mute.title = sound.muted ? 'Unmute' : 'Mute';
    this.mute.classList.toggle('is-off', sound.muted);
    for (const s of this.switches) s.input.checked = s.get();
    const zoom = this.ctx.board?.zoom ?? 1;
    this.slider.value = String(zoom);
    this.zoomOut.disabled = zoom <= 1;
    this.zoomIn.disabled = zoom >= 2.6;
    if (this.ctx.leave) {
      this.leave.innerHTML = '';
      this.leave.append(this.icon(ICON.door), this.ctx.leave.label);
    }
  }

  private setOpen(open: boolean): void {
    this.card.hidden = !open;
    this.toggle.setAttribute('aria-expanded', String(open));
    this.toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    this.toggle.classList.toggle('is-open', open);
    if (!open && this.ctx.leave) {
      this.armed = 0;
      this.sync();
    }
  }

  private icon(markup: string): HTMLElement {
    const span = el('span', { class: 'menu__icon' });
    span.innerHTML = markup;
    return span;
  }

  private switchRow(icon: string, label: string, get: () => boolean, flip: () => void): HTMLElement {
    const input = el('input', { type: 'checkbox', role: 'switch', class: 'switch', 'aria-label': label });
    input.checked = get();
    input.addEventListener('change', flip);
    this.switches.push({ input, get });
    return el('label', { class: 'menu__row' }, this.icon(icon), el('span', { class: 'menu__label' }, label), input);
  }
}
