import { sound } from '../audio/sound';
import type { Voice } from '../net/voice';
import { el } from './dom';
import { fullscreenOffered, install, installLabel, installOffered, isFullscreen, onFullscreenChange, onInstallChange, toggleFullscreen } from './fullscreen';
import { showHelp } from './help';
import { ICON } from './icons';
import { languagePicker } from './language';
import { GRAPHICS, graphics } from '../three/graphics';
import type { Graphics } from '../three/graphics';
import { drawMic } from './mic';
import { tips } from './tips';
import { Pulse } from './pulse';
import type { Line } from './pulse';
import type { BoardRenderer } from './renderer';
import { say } from '../i18n';

const iconButton = (icon: string, label: string, className = ''): HTMLButtonElement => {
  const b = el('button', { class: ['rail__btn', className], type: 'button', 'aria-label': label, title: label });
  b.innerHTML = icon;
  return b;
};

const GRAPHICS_LABEL: Record<Graphics, string> = { auto: say('Auto'), high: say('High'), medium: say('Medium'), low: say('Low') };

export interface MenuContext {
  /** Only the menu button on the edge, for the title screen and the hub. */
  bare?: boolean;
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
 * The round buttons on the screen edge and the settings card behind the menu button. A game keeps only the menu and
 * auto play on the board; mute and full screen have their buttons on the other screens, and the card holds everything.
 * It lives outside the app root, so it stays put while screens change underneath.
 */
export class Menu {
  private readonly rail = el('nav', { class: 'rail', 'aria-label': say('Game controls') });
  private readonly card = el('section', { class: 'menu', 'aria-label': say('Menu'), hidden: true });
  private readonly toggle = iconButton(ICON.bars, say('Open menu'), 'rail__menu');
  private readonly mute = iconButton(ICON.speaker, say('Mute'));
  private readonly full = iconButton(ICON.expand, say('Full screen'), 'rail__full');
  private readonly autoButton = iconButton(ICON.robot, say('Auto play'), 'rail__auto');
  private readonly micButton = iconButton(ICON.mic, say('Join voice chat'), 'rail__mic');
  private readonly callRow: HTMLElement;
  private voice: Voice | null = null;
  private readonly slider = el('input', { type: 'range', min: '1', max: '2.6', step: '0.01', 'aria-label': say('Zoom') });
  private readonly zoomRow: HTMLElement;
  private readonly languageRow = languagePicker(say('Language'));
  private readonly graphicsNow = el('small', { 'aria-live': 'polite' });
  private readonly graphicsRow = this.buildGraphics();
  private readonly soundRows: HTMLElement[];
  private readonly leave = el('button', { class: 'menu__item menu__item--danger', type: 'button' });
  private readonly switches: { input: HTMLInputElement; get: () => boolean }[] = [];
  private readonly pulse = new Pulse();
  private ctx: MenuContext = {};
  private armed = 0;

  constructor() {
    this.autoButton.append(el('b', { 'aria-hidden': 'true' }, say('AUTO')));
    this.rail.append(this.toggle, this.mute, this.full, this.autoButton, this.micButton, this.pulse.el);
    this.micButton.addEventListener('click', () => this.voice?.press());
    this.autoButton.addEventListener('click', () => this.ctx.auto?.set(!this.ctx.auto.on));
    this.toggle.setAttribute('aria-expanded', 'false');
    this.toggle.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setOpen(this.card.hidden);
    });
    this.mute.addEventListener('click', () => sound.toggleMute());
    this.slider.addEventListener('input', () => this.ctx.board?.setZoom?.(Number(this.slider.value)));

    const zoomMinus = el('button', { class: 'menu__mini', type: 'button', 'aria-label': say('Zoom out') });
    zoomMinus.innerHTML = ICON.minus;
    zoomMinus.addEventListener('click', () => this.zoomBy(0.8));
    const zoomPlus = el('button', { class: 'menu__mini', type: 'button', 'aria-label': say('Zoom in') });
    zoomPlus.innerHTML = ICON.plus;
    zoomPlus.addEventListener('click', () => this.zoomBy(1.25));
    this.zoomRow = el('div', { class: 'menu__row' }, this.icon(ICON.zoom), el('span', { class: 'menu__label' }, say('Zoom')), el('div', { class: 'menu__zoom' }, zoomMinus, this.slider, zoomPlus));

    const fullscreen = el('button', { class: 'menu__item', type: 'button' });
    const syncFullscreen = () => {
      fullscreen.innerHTML = '';
      const label = isFullscreen() ? say('Exit full screen') : say('Full screen');
      const icon = isFullscreen() ? ICON.shrink : ICON.expand;
      fullscreen.append(this.icon(icon), label);
      this.full.innerHTML = icon;
      this.full.title = label;
      this.full.setAttribute('aria-label', label);
    };
    fullscreen.hidden = !fullscreenOffered();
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

    const help = el('button', { class: 'menu__item', type: 'button' }, this.icon(ICON.help), say('How to play'));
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
        this.leave.lastChild!.textContent = say('Tap again to leave');
        return;
      }
      this.setOpen(false);
      leave.run();
    });

    this.soundRows = [
      this.switchRow(ICON.music, say('Music'), () => sound.musicOn, () => sound.toggleMusic()),
      this.switchRow(ICON.bell, say('Sound effects'), () => sound.sfxOn, () => sound.toggleSfx()),
    ];
    this.callRow = this.switchRow(ICON.mic, say('Voice chat'), () => !!this.voice && this.voice.state !== 'off', () => (this.voice?.state === 'off' ? this.voice.join() : this.voice?.leave()));
    this.card.append(
      el(
        'div',
        { class: 'menu__card' },
        el('h2', { class: 'menu__title' }, say('Menu')),
        this.switchRow(ICON.speaker, say('Sound'), () => !sound.muted, () => sound.toggleMute()),
        ...this.soundRows,
        this.callRow,
        this.switchRow(ICON.bulb, say('Tips'), () => tips.on, () => tips.setOn(!tips.on)),
        this.switchRow(ICON.pulse, say('Ping & FPS'), () => this.pulse.on, () => this.pulse.setOn(!this.pulse.on)),
        this.zoomRow,
        this.graphicsRow,
        this.languageRow,
        el('div', { class: 'menu__actions' }, fullscreen, add, help, this.leave),
      ),
    );

    document.addEventListener('pointerdown', (e) => {
      const target = e.target as Node;
      if (!this.card.hidden && !this.card.contains(target) && !this.toggle.contains(target)) this.setOpen(false);
    });
    addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !this.card.hidden) this.setOpen(false);
      if ((e.target as HTMLElement).closest?.('input:not([type=checkbox]), textarea')) return;
      if (e.code === 'KeyM' && !e.repeat && !e.metaKey && !e.ctrlKey && this.voice && this.voice.state !== 'off') this.voice.press();
      if (!this.ctx.board) return;
      if (e.key === '+' || e.key === '=') this.zoomBy(1.25);
      if (e.key === '-') this.zoomBy(0.8);
    });
    sound.onChange(() => this.sync());
    tips.onChange(() => this.sync());
    graphics.onChange(() => this.syncGraphics());
    this.syncGraphics();
    document.body.append(this.rail, this.card);
    this.setContext({});
  }

  /** Called on every screen change: a game leaves only the menu and auto play on the edge. */
  setContext(ctx: MenuContext): void {
    this.ctx = ctx;
    const zoomable = !!ctx.board?.setZoom;
    const bare = !!ctx.board || !!ctx.bare;
    this.mute.hidden = bare;
    this.full.hidden = bare || !fullscreenOffered();
    this.zoomRow.hidden = !zoomable;
    // Another language starts the page again, which would end a match on this device.
    this.languageRow.hidden = !!ctx.board;
    if (ctx.auto) ctx.auto.onChange = () => this.sync();
    document.body.classList.toggle('has-board', zoomable);
    if (ctx.board) ctx.board.onZoom = () => this.sync();
    this.pulse.watch(ctx.board ?? null, ctx.line ?? null);
    this.leave.hidden = !ctx.leave;
    this.armed = 0;
    this.sync();
    this.setOpen(false);
  }

  /** The online room's voice chat, for people at the table; null everywhere else. */
  setVoice(voice: Voice | null): void {
    if (voice === this.voice) return;
    this.voice = voice;
    voice?.onChange(() => this.voice === voice && this.sync());
    this.sync();
  }

  private zoomBy(factor: number): void {
    const board = this.ctx.board;
    if (board?.setZoom) board.setZoom((board.zoom ?? 1) * factor);
  }

  private sync(): void {
    this.mute.innerHTML = sound.muted ? ICON.muted : ICON.speaker;
    this.mute.setAttribute('aria-label', sound.muted ? say('Unmute') : say('Mute'));
    this.mute.title = sound.muted ? say('Unmute') : say('Mute');
    this.mute.classList.toggle('is-off', sound.muted);
    // On the board only during a call, when muting has to be quick; joining is in the lobby and in the menu.
    this.micButton.hidden = !this.voice || !this.ctx.board || this.voice.state === 'off';
    this.callRow.hidden = !this.voice;
    if (this.voice) drawMic(this.micButton, this.voice);
    const auto = this.ctx.auto;
    this.autoButton.hidden = !auto?.offered;
    this.autoButton.classList.toggle('is-on', !!auto?.on);
    this.autoButton.setAttribute('aria-pressed', String(!!auto?.on));
    this.autoButton.title = auto?.on ? say('Stop auto play') : say('Let a bot play for you');
    // With all sound off, what plays when it comes back can wait.
    for (const row of this.soundRows) {
      row.classList.toggle('is-idle', sound.muted);
      row.querySelector('input')!.disabled = sound.muted;
    }
    for (const s of this.switches) s.input.checked = s.get();
    const zoom = this.ctx.board?.zoom ?? 1;
    this.slider.value = String(zoom);
    if (this.ctx.leave) {
      this.leave.innerHTML = '';
      this.leave.append(this.icon(ICON.door), this.ctx.leave.label);
    }
  }

  private setOpen(open: boolean): void {
    this.card.hidden = !open;
    this.toggle.setAttribute('aria-expanded', String(open));
    this.toggle.setAttribute('aria-label', open ? say('Close menu') : say('Open menu'));
    this.toggle.classList.toggle('is-open', open);
    if (!open && this.ctx.leave) {
      this.armed = 0;
      this.sync();
    }
  }

  /** Works in the middle of a match too, so the change can be seen right away. */
  private buildGraphics(): HTMLElement {
    const options = GRAPHICS.map((g) => {
      const b = el('button', { type: 'button', role: 'radio', 'data-graphics': g }, GRAPHICS_LABEL[g]);
      b.addEventListener('click', () => graphics.choose(g));
      return b;
    });
    const group = el('div', { class: 'menu__pick', role: 'radiogroup', 'aria-label': say('Graphics') }, ...options);
    group.addEventListener('keydown', (e) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      const next = options[(options.indexOf(document.activeElement as HTMLButtonElement) + step + options.length) % options.length];
      next.click();
      next.focus();
    });
    return el('div', { class: 'menu__graphics' }, el('div', { class: 'menu__row' }, this.icon(ICON.screen), el('span', { class: 'menu__label' }, say('Graphics')), this.graphicsNow), group);
  }

  private syncGraphics(): void {
    for (const b of this.graphicsRow.querySelectorAll<HTMLButtonElement>('[data-graphics]')) {
      const on = b.dataset.graphics === graphics.choice;
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
    }
    // On auto, what this device ended up with.
    this.graphicsNow.textContent = graphics.choice === 'auto' ? say`Now: ${GRAPHICS_LABEL[graphics.grade]}` : '';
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
