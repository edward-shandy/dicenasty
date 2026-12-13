import { RuleError, botAction, createGame, playerById, step } from '@dicenasty/engine';
import type { Action, GameEvent, GameState, PlayerId } from '@dicenasty/engine';
import { describe, money, tileName } from './format';
import { BoardView } from './view/board';
import { RollControl } from './view/dice';
import { el, sleep } from './view/dom';
import type { BoardRenderer } from './view/renderer';
import { PlayersView, type Seat } from './view/hud';
import { Popups } from './view/popup';
import type { StateMessage } from './net/online';

/** How an online game talks to its room; the server runs the engine, so moves are sent rather than applied. */
export interface OnlineLink {
  /** The seat this tab plays, or null when watching. */
  you: PlayerId | null;
  initial: GameState;
  send(action: Action): void;
  onAgain(): void;
  onLeave(): void;
}

const LOG_LINES = 6;
const BOT_THINK_MS = 650;

/** One hotseat game: owns the engine state, plays event animations and asks the right seat for input. */
export class Game {
  state: GameState;
  private busy = false;
  private readonly board: BoardRenderer;
  private readonly roll = new RollControl();
  private readonly top = el('div', { class: 'hud__top' });
  private readonly bottom = el('div', { class: 'hud__bottom' });
  private readonly resizeObserver = new ResizeObserver(() => this.updateInsets());
  private readonly players: PlayersView;
  private readonly popups: Popups;
  private readonly prompt = el('div', { class: 'prompt', 'aria-live': 'polite' });
  private readonly actions = el('div', { class: 'center__actions' });
  private readonly log = el('ol', { class: 'log', 'aria-label': 'Game log' });
  private readonly toasts = el('div', { class: 'toasts', 'aria-live': 'polite' });
  /** Online: a move was sent and the server's answer hasn't arrived yet. */
  private waiting = false;
  private readonly inbox: StateMessage[] = [];
  private draining = false;
  private version = 0;
  /** When the pending decision runs out, in performance.now() time, or null. */
  private deadline: number | null = null;
  private readonly timer = el('span', { class: 'prompt__timer num', 'aria-hidden': 'true' });
  private timerLoop = 0;

  constructor(
    host: HTMLElement,
    readonly seats: Seat[],
    readonly seed: number,
    /** Builds the 3D board, or null to use the flat 2D board. */
    make3D: (() => BoardRenderer) | null,
    private readonly onNewGame: (seats: Seat[], seed?: number) => void,
    private readonly onSetup: (seats: Seat[]) => void,
    private readonly online: OnlineLink | null = null,
  ) {
    this.state = online ? online.initial : createGame({ seed, players: seats.map(({ id, name, token }) => ({ id, name, token })) });
    this.players = new PlayersView(this.state, seats);
    this.popups = new Popups(host);
    this.roll.onRoll = (aim) => this.act(aim ? { type: 'ROLL', playerId: this.decider, aim } : { type: 'ROLL', playerId: this.decider });

    if (make3D) {
      const board = make3D();
      this.board = board;
      this.top.append(this.prompt);
      this.bottom.append(this.roll.el, this.actions);
      this.log.classList.add('hud__log');
      host.replaceChildren(el('main', { class: 'stage' }, board.el), el('div', { class: 'hud' }, this.players.el, this.top, this.bottom, this.log), this.toasts);
      this.resizeObserver.observe(document.documentElement);
      this.resizeObserver.observe(this.players.el);
      board.onLayout = () => this.pinControls();
      new ResizeObserver(() => this.pinControls()).observe(this.bottom);
    } else {
      const board = new BoardView();
      this.board = board;
      board.center.append(el('h2', { class: 'logo center__logo' }, 'Dicenasty'), this.prompt, board.dice.el, this.roll.el, this.actions, this.log);
      host.replaceChildren(el('main', { class: 'table' }, this.players.el, board.el), this.toasts);
    }
    this.board.onTileClick = (tile) => this.act({ type: 'PICK_TILE', playerId: this.decider, tile });
    this.board.onTileInspect = (tile) => {
      if (!this.popups.open) this.popups.detail(this.state, tile);
    };
  }

  /** Stops the render loop and observers; call before replacing this game. */
  dispose(): void {
    clearInterval(this.timerLoop);
    this.popups.close();
    this.popups.closeDetail();
    this.resizeObserver.disconnect();
    this.board.dispose?.();
  }

  /** Tells the 3D camera which part of the screen the HUD leaves free. */
  private updateInsets(): void {
    if (!this.board.setInsets) return;
    const wide = innerWidth > 900;
    const players = this.players.el.getBoundingClientRect();
    const top = this.top.getBoundingClientRect();
    // Wide screens keep the cards in the corners, which the diagonal board leaves empty.
    this.board.setInsets({ left: 8, right: 8, top: Math.max(top.bottom, wide ? 0 : players.bottom) + 4, bottom: 8 });
  }

  /** Pins the roll controls to the lagoon, between the dice and the START corner. */
  /**
   * Puts the roll control on the open water inside the board, in front of the dice, and shrinks it until it
   * fits inside the lagoon's on-screen diamond, so it never covers a tile.
   */
  private pinControls(): void {
    const { screenPoint, lagoonHalf } = this.board;
    if (!screenPoint || !lagoonHalf) return;
    const at = (x: number, z: number) => screenPoint.call(this.board, x, 0.2, z);
    const inner = lagoonHalf - 0.15;
    const centre = at(lagoonHalf * 0.5, lagoonHalf * 0.5);
    const lagoon = [at(-inner, -inner), at(inner, -inner), at(inner, inner), at(-inner, inner)];
    const inside = (x: number, y: number) =>
      lagoon.every((a, i) => {
        const b = lagoon[(i + 1) % 4];
        return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x) >= 0;
      }) ||
      lagoon.every((a, i) => {
        const b = lagoon[(i + 1) % 4];
        return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x) <= 0;
      });
    const w = this.bottom.offsetWidth || 1;
    const h = this.bottom.offsetHeight || 1;
    let scale = 1;
    for (; scale > 0.45; scale -= 0.05) {
      const hw = (w * scale) / 2;
      const hh = (h * scale) / 2;
      if ([[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].every(([dx, dy]) => inside(centre.x + dx, centre.y + dy))) break;
    }
    this.bottom.style.left = `${centre.x}px`;
    this.bottom.style.top = `${centre.y}px`;
    this.bottom.style.scale = String(Math.max(scale, 0.45));
  }

  start(): void {
    this.addLog(this.online ? 'Online game started' : `Game started · seed ${this.seed}`);
    this.timerLoop = window.setInterval(() => this.tickTimer(), 250);
    this.render();
    this.updateInsets();
    this.prompt.replaceChildren();
    void this.next();
  }

  private get decider(): PlayerId {
    return this.state.pending!.playerId;
  }

  private seat(id: PlayerId): Seat {
    return this.seats.find((s) => s.id === id)!;
  }

  private render(pickable: number[] = []): void {
    this.board.render(this.state, pickable);
    this.players.render(this.state);
  }

  /** Shows whatever the current decision needs: roll button, popup, tile picker, or a bot move. */
  private async next(): Promise<void> {
    const s = this.state;
    this.actions.replaceChildren();
    if (s.winner) {
      this.prompt.replaceChildren(el('span', { class: 'prompt__ribbon' }, `${playerById(s, s.winner.playerId).name} wins!`));
      this.roll.setEnabled(false);
      this.popups.gameOver(
        s,
        () => (this.online ? this.online.onAgain() : this.onNewGame(this.seats)),
        () => (this.online ? this.online.onLeave() : this.onSetup(this.seats)),
      );
      return;
    }
    const p = s.pending!;
    const me = playerById(s, p.playerId);
    const seat = this.seat(p.playerId);
    this.setPrompt(`${me.name}'s turn`);

    if (this.online) {
      if (p.playerId !== this.online.you) {
        this.roll.setEnabled(false);
        this.setPrompt(seat.bot ? `${me.name} is thinking…` : `Waiting for ${me.name}…`);
        return;
      }
    } else if (seat.bot) {
      this.roll.setEnabled(false);
      await sleep(BOT_THINK_MS);
      if (this.state === s) void this.act(botAction(s));
      return;
    }

    switch (p.type) {
      case 'ROLL':
        this.setPrompt(this.state.turn.doubles > 0 ? `Doubles! ${me.name}, roll again` : `${me.name}, roll the dice`);
        this.roll.setEnabled(true);
        this.roll.focus();
        return;
      case 'STRANDED':
        this.popups.stranded(
          s,
          p,
          () => this.act({ type: 'ROLL', playerId: p.playerId }),
          () => this.act({ type: 'PAY_BAIL', playerId: p.playerId }),
        );
        return;
      case 'BUY':
        this.popups.buy(
          s,
          p,
          (level) => this.act({ type: 'BUY', playerId: p.playerId, level }),
          () => this.act({ type: 'PASS', playerId: p.playerId }),
        );
        return;
      case 'UPGRADE':
        this.popups.upgrade(
          s,
          p,
          (level) => this.act({ type: 'BUILD', playerId: p.playerId, level }),
          () => this.act({ type: 'PASS', playerId: p.playerId }),
        );
        return;
      case 'TAKEOVER':
        this.popups.takeover(
          s,
          p,
          () => this.act({ type: 'TAKEOVER', playerId: p.playerId }),
          () => this.act({ type: 'PASS', playerId: p.playerId }),
        );
        return;
      case 'JET':
        this.setPrompt(`${me.name}, tap a tile to fly there`);
        this.render(p.tiles);
        this.actions.append(...this.tilePicker(p.tiles, 'Fly'), this.smallButton('Roll instead', () => this.act({ type: 'ROLL', playerId: p.playerId })));
        return;
      case 'FESTIVAL':
        this.setPrompt('Pick a country to host the Grand Festival');
        this.render(p.tiles);
        this.actions.append(...this.tilePicker(p.tiles, 'Host'), this.smallButton('Skip', () => this.act({ type: 'PASS', playerId: p.playerId })));
        return;
      case 'FREE_UPGRADE':
        this.setPrompt('Pick a country to upgrade for free');
        this.render(p.tiles);
        this.actions.append(...this.tilePicker(p.tiles, 'Upgrade'), this.smallButton('Skip', () => this.act({ type: 'PASS', playerId: p.playerId })));
        return;
    }
  }

  /** Applies an action, animates what happened, then moves on to the next decision. */
  async act(action: Action): Promise<void> {
    if (this.busy || this.waiting) return;
    if (this.online) {
      this.waiting = true;
      this.popups.close();
      this.roll.setEnabled(false);
      this.actions.replaceChildren();
      this.online.send(action);
      return;
    }
    const prev = this.state;
    let next: GameState;
    try {
      next = step(prev, action);
    } catch (err) {
      if (!(err instanceof RuleError)) throw err;
      console.warn(err.message);
      this.toast("That move isn't allowed right now");
      return;
    }
    this.busy = true;
    this.popups.close();
    this.roll.setEnabled(false);
    this.actions.replaceChildren();
    this.state = next;
    this.board.render(prev);
    await this.play(next);
    this.render();
    this.busy = false;
    void this.next();
  }

  /** Online: queues a state from the server and plays the queue in order. */
  receive(msg: StateMessage): void {
    if (!msg.sync && msg.version <= this.version) return;
    this.inbox.push(msg);
    if (!this.draining) void this.drain();
  }

  /** Online: the server refused the last move, so offer the decision again. */
  rejected(message: string): void {
    if (!this.waiting) return;
    this.waiting = false;
    this.toast(message);
    void this.next();
  }

  private async drain(): Promise<void> {
    this.draining = true;
    this.busy = true;
    while (this.inbox.length) {
      const msg = this.inbox.shift()!;
      this.popups.close();
      this.roll.setEnabled(false);
      this.actions.replaceChildren();
      this.deadline = msg.msLeft === null ? null : msg.receivedAt + msg.msLeft;
      const prev = this.state;
      this.state = msg.state;
      this.version = msg.version;
      if (msg.sync) this.render();
      else {
        this.board.render(prev);
        await this.play(msg.state);
        this.render();
      }
    }
    this.busy = false;
    this.draining = false;
    this.waiting = false;
    void this.next();
  }

  /** Online: shows a player's connection state on their card. */
  setPresence(id: PlayerId, connected: boolean): void {
    this.players.setPresence(id, connected);
  }

  private tickTimer(): void {
    const left = this.deadline === null || this.busy ? null : Math.ceil((this.deadline - performance.now()) / 1000);
    this.timer.hidden = left === null;
    if (left === null) return;
    this.timer.textContent = String(Math.max(0, left));
    this.timer.classList.toggle('is-low', left <= 5);
  }

  private async play(next: GameState): Promise<void> {
    let shown = false;
    const showState = () => {
      if (shown) return;
      shown = true;
      this.board.render(next);
      this.players.render(next);
    };
    for (const event of next.events) {
      const line = describe(event, next);
      if (line) this.addLog(line);
      await this.animate(event, next, showState);
    }
    showState();
  }

  private async animate(e: GameEvent, next: GameState, showState: () => void): Promise<void> {
    const name = (id: PlayerId) => playerById(next, id).name;
    switch (e.type) {
      case 'ROLLED':
        this.setPrompt(`${name(e.playerId)} rolls${e.roll.aim ? ` (aiming ${e.roll.aim})` : ''}…`);
        return this.board.rollDice(e.roll.dice);
      case 'MOVED':
        return e.via === 'roll' ? this.board.walk(e.playerId, e.to) : this.board.fly(e.playerId, e.to);
      case 'TURN_STARTED':
        return;
    }
    showState();
    switch (e.type) {
      case 'SALARY':
        this.players.floatCash(e.playerId, e.amount);
        this.board.coins('bank', e.playerId);
        return sleep(200);
      case 'CASH':
        this.players.floatCash(e.playerId, e.amount);
        return sleep(300);
      case 'BOUGHT':
      case 'BUILT':
        this.board.flash(e.tile);
        this.players.floatCash(e.playerId, -e.cost);
        if (e.cost) this.board.coins(e.playerId, 'bank');
        return sleep(450);
      case 'RENT_PAID':
        this.board.flash(e.tile);
        this.board.coins(e.playerId, e.ownerId);
        this.players.floatCash(e.playerId, -e.amount);
        this.players.floatCash(e.ownerId, e.amount);
        this.toast(`${name(e.playerId)} paid ${money(e.amount)} rent to ${name(e.ownerId)}`);
        return sleep(700);
      case 'TAKEOVER':
        this.board.flash(e.tile);
        this.board.coins(e.playerId, e.fromId);
        this.players.floatCash(e.playerId, -e.cost);
        this.players.floatCash(e.fromId, e.cost);
        this.toast(`${name(e.playerId)} took over ${tileName(e.tile)}!`);
        return sleep(700);
      case 'TAKEOVER_BLOCKED':
        this.toast(`🛡️ ${name(e.ownerId)}'s shield blocked the takeover`);
        return sleep(700);
      case 'FESTIVAL':
        this.board.confetti(e.tile);
        this.toast(`🎉 Grand Festival! Rent ×${e.multiplier}`);
        return sleep(600);
      case 'FORTUNE':
        // Online games can't wait on one player's click, so the card always closes on its own there.
        return this.popups.fortune(e.card, name(e.playerId), !!this.online || this.seat(e.playerId).bot);
      case 'TAX_PAID':
        this.players.floatCash(e.playerId, -e.amount);
        this.board.coins(e.playerId, 'bank');
        this.toast(`💰 ${name(e.playerId)} paid ${money(e.amount)} tax`);
        return sleep(500);
      case 'STRANDED':
        this.toast(`🏝️ ${name(e.playerId)} is stranded!`);
        return sleep(500);
      case 'ESCAPED':
        this.toast(`⛵ ${name(e.playerId)} sailed away`);
        return sleep(400);
      case 'JET_READY':
        this.toast(`✈️ ${name(e.playerId)} can fly anywhere next turn`);
        return sleep(500);
      case 'SOLD':
        this.board.flash(e.tile);
        this.players.floatCash(e.playerId, e.amount);
        return sleep(350);
      case 'BANKRUPT':
        this.toast(`💸 ${name(e.playerId)} went bankrupt`);
        return sleep(900);
      default:
        return;
    }
  }

  private setPrompt(text: string): void {
    this.prompt.replaceChildren(el('span', { class: 'prompt__ribbon' }, text, this.online ? this.timer : null));
    this.tickTimer();
  }

  /** Keyboard-friendly alternative to clicking a tile on the board. */
  private tilePicker(tiles: number[], verb: string): HTMLElement[] {
    const select = el('select', { class: 'picker', 'aria-label': 'Choose a tile' }, ...tiles.map((t) => el('option', { value: String(t) }, tileName(t))));
    const go = this.smallButton(verb, () => this.act({ type: 'PICK_TILE', playerId: this.decider, tile: Number(select.value) }));
    return [select, go];
  }

  private smallButton(label: string, onClick: () => void): HTMLButtonElement {
    const b = el('button', { class: 'btn btn--small btn--ghost', type: 'button' }, label);
    b.addEventListener('click', onClick);
    return b;
  }

  private addLog(line: string): void {
    this.log.prepend(el('li', {}, line));
    while (this.log.children.length > LOG_LINES) this.log.lastElementChild?.remove();
  }

  private toast(text: string): void {
    const t = el('div', { class: 'toast' }, text);
    this.toasts.append(t);
    t.addEventListener('animationend', () => t.remove());
  }
}
