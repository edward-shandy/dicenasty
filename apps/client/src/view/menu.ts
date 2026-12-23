import { sound } from '../audio/sound';
import { el } from './dom';
import { fullscreenOffered, install, installLabel, installOffered, isFullscreen, onFullscreenChange, onInstallChange, toggleFullscreen } from './fullscreen';
import { showHelp } from './help';
import { ICON } from './icons';
import { tips } from './tips';
import { Pulse } from './pulse';
import type { Line } from './pulse';
import type { BoardRenderer } from './renderer';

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
  /** Auto play for whoever plays at this screen. */
  auto?: { readonly offered: boolean; readonly on: boolean; set(on: boolean): void; onChange: () => void } | null;
  /** The online room, for the ping. */
  line?: Line | null;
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
  private readonly full = iconButton(ICON.expand, 'Full screen', 'rail__full');
  private readonly autoButton = iconButton(ICON.robot, 'Auto play', 'rail__auto');
  private readonly zoomIn = iconButton(ICON.plus, 'Zoom in');
  private readonly zoomOut = iconButton(ICON.minus, 'Zoom out');
  private readonly zoomGroup = el('div', { class: 'rail__zoom' }, this.zoomIn, this.zoomOut);
  private readonly slider = el('input', { type: 'range', min: '1', max: '2.6', step: '0.01', 'aria-label': 'Zoom' });
  private readonly zoomRow: HTMLElement;
  private readonly autoRow: HTMLElement;
  private readonly leave = el('button', { class: 'menu__item menu__item--danger', type: 'button' });
  private readonly switches: { input: HTMLInputElement; get: () => boolean }[] = [];
  private readonly pulse = new Pulse();
  private ctx: MenuContext = {};
  private armed = 0;

  constructor() {
    this.autoButton.append(el('b', { 'aria-hidden': 'true' }, 'AUTO'));
    this.rail.append(this.toggle, this.mute, this.full, this.autoButton, this.zoomGroup, this.pulse.el);
    this.autoButton.addEventListener('click', () => this.ctx.auto?.set(!this.ctx.auto.on));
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
      const label = isFullscreen() ? 'Exit full screen' : 'Full screen';
      const icon = isFullscreen() ? ICON.shrink : ICON.expand;
      fullscreen.append(this.icon(icon), label);
      this.full.innerHTML = icon;
      this.full.title = label;
      this.full.setAttribute('aria-label', label);
    };
    fullscreen.hidden = this.full.hidden = !fullscreenOffered();
    this.full.addEventListener('click', () => void toggleFullscreen());
    fullscreen.addEventListener('click', () => {
      this.setOpen(false);
      void toggleFullscreen();
    });
    onFullscreenChange(syncFullscreen);
    syncFullscreen();

    const add = el('button', { class: 'menu__item', type: 'button' }, this.icon(ICON.phone), installLabel());
    add.addEventListener('click', () => {
      this.setOpen(false);
      void install();
    });
    const syncInstall = () => void (add.hidden = !installOffered());
    onInstallChange(syncInstall);
    syncInstall();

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

    this.autoRow = this.switchRow(ICON.robot, 'Auto play', () => !!this.ctx.auto?.on, () => this.ctx.auto?.set(!this.ctx.auto.on));
    this.card.append(
      el(
        'div',
        { class: 'menu__card' },
        el('h2', { class: 'menu__title' }, 'Menu'),
        this.switchRow(ICON.music, 'Music', () => sound.musicOn, () => sound.toggleMusic()),
        this.switchRow(ICON.bell, 'Sound effects', () => sound.sfxOn, () => sound.toggleSfx()),
        this.switchRow(ICON.bulb, 'Tips', () => tips.on, () => tips.setOn(!tips.on)),
        this.switchRow(ICON.pulse, 'Ping & FPS', () => this.pulse.on, () => this.pulse.setOn(!this.pulse.on)),
        this.autoRow,
        this.zoomRow,
        el('div', { class: 'menu__actions' }, fullscreen, add, help, this.leave),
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
    if (ctx.auto) ctx.auto.onChange = () => this.sync();
    document.body.classList.toggle('has-board', zoomable);
    if (ctx.board) ctx.board.onZoom = () => this.sync();
    this.pulse.watch(ctx.board ?? null, ctx.line ?? null);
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
    const auto = this.ctx.auto;
    this.autoRow.hidden = this.autoButton.hidden = !auto?.offered;
    this.autoButton.classList.toggle('is-on', !!auto?.on);
    this.autoButton.setAttribute('aria-pressed', String(!!auto?.on));
    this.autoButton.title = auto?.on ? 'Stop auto play' : 'Let a bot play for you';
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
