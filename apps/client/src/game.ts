import { wordmark } from './view/wordmark';
import { BOARD, DICE, ECONOMY, RuleError, SKILL_TEXT, WONDER_TILES, WORLD_TEXT, botAction, characterOf, createGame, heldBySide, investedValue, newReaches, playerById, step, rentFor, sideOf, wondersOwned } from '@dicenasty/engine';
import { savedRules } from './view/setup';
import type { Action, GameEvent, GameState, PlayerId } from '@dicenasty/engine';
import { sound } from './audio/sound';
import { SKILL_ICON, TOKEN_COLOR, TOURISM_NAME, describe, money, tileName } from './format';
import { TEAM } from './view/teams';
import { AutoPanel, IdleWatch } from './view/auto';
import { BoardView } from './view/board';
import { RollControl } from './view/dice';
import { el, sleep } from './view/dom';
import type { BoardRenderer } from './view/renderer';
import { PlayersView, type Seat } from './view/hud';
import { preloadLandmark } from './view/landmarks';
import { choicePin, landingOn, moneyPin, rentPin, rentTimes, setBanner, setBroken, setCompleted, targetPin, type ColourSet } from './view/moments';
import { Popups } from './view/popup';
import { cornerBanner, isCorner, preloadCorner, type Corner } from './view/corners';
import { luckBanner } from './view/luck';
import { failureText, wallet } from './net/profile';
import { Results, knockedOut, outcomeFor, preloadResults } from './view/results';
import { Tally } from './view/tally';
import { tips, type TipId } from './view/tips';
import { oldNews } from './net/catchup';
import type { StateMessage } from './net/online';
import type { Heard } from './net/voice';
import { TURN_MS } from '@dicenasty/room';
import type { Emote, Reward, RoomView } from '@dicenasty/room';
import { Emotes } from './view/emotes';
import { feelings } from './view/feelings';
import { WIN_NAME, crownPin, hunters, reachBanner, spoiled } from './view/reach';
import { say } from './i18n';

/** How an online game talks to its room; the server runs the engine, so moves are sent rather than applied. */
export interface OnlineLink {
  /** The seat this tab plays, or null when watching. */
  you: PlayerId | null;
  initial: GameState;
  send(action: Action): void;
  /** Asks the server to play this seat, or to hand it back. */
  setAuto(on: boolean): void;
  /** Ready for another match in the same room, or not after all. */
  onAgain(on: boolean): void;
  /** Host only: takes everyone back to the room, to change seats or rules. */
  onRoom(): void;
  emote(emote: Emote): void;
  onLeave(): void;
}

const LOG_LINES = 6;
const BOT_THINK_MS = 650;
/** How long a throw being aimed may run over the time to roll. */
const HOLD_GRACE_MS = 3_000;
/** On one device the clock stands still while the rules or the menu are open. */
const PAUSES_CLOCK = '.modal--help, .modal--fs, .menu:not([hidden])';

/** The one-time tip for each decision a human makes. */
const TIP_FOR: Partial<Record<NonNullable<GameState['pending']>['type'], TipId>> = {
  ROLL: 'roll',
  BUY: 'buy',
  UPGRADE: 'upgrade',
  TAKEOVER: 'takeover',
  STRANDED: 'stranded',
  JET: 'jet',
  FESTIVAL: 'festival',
  FREE_UPGRADE: 'freeUpgrade',
  DEAL: 'deal',
  TYPHOON: 'typhoon',
};

/** A phone, upright or sideways, where the stylesheet already makes the roll control smaller. */
const PHONE = '(max-width: 640px), (max-height: 500px)';

/** One hotseat game: owns the engine state, plays event animations and asks the right seat for input. */
export class Game {
  state: GameState;
  private busy = false;
  /** Set when the player leaves: nothing may play, sound or move on after that. */
  private gone = false;
  private readonly board: BoardRenderer;
  private readonly roll = new RollControl();
  private readonly top = el('div', { class: 'hud__top' });
  private readonly bottom = el('div', { class: 'hud__bottom' });
  private readonly resizeObserver = new ResizeObserver(() => this.updateInsets());
  private readonly pinObserver = new ResizeObserver(() => this.pinControls());
  private readonly newsObserver = new ResizeObserver(() => this.placeNews());
  private readonly players: PlayersView;
  private readonly popups: Popups;
  private readonly prompt = el('div', { class: 'prompt', 'aria-live': 'polite' });
  private readonly actions = el('div', { class: 'center__actions' });
  private readonly log = el('ol', { class: 'log', 'aria-label': say('Game log') });
  private readonly toasts = el('div', { class: 'toasts', 'aria-live': 'polite' });
  /** Online: a move was sent and the server's answer hasn't arrived yet. */
  private waiting = false;
  /** The board before the move being shown, to tell what changed. */
  private before!: GameState;
  /** This move's salary was already paid out as the token passed START. */
  private salaryShown = false;
  private readonly tally = new Tally();
  private results: Results | null = null;
  private reward: Reward | null = null;
  /** The room as the server last described it, for the results screen. */
  private room: RoomView | null = null;
  private readonly emotes: Emotes | null;
  /** The crowns over tiles that would win someone the match, and what they stand for. */
  private crowns: { key: string; down: (() => void)[] } = { key: '', down: [] };
  /** The card that tells someone here they are out while the match goes on. */
  private knockout: HTMLElement | null = null;
  private readonly inbox: StateMessage[] = [];
  private draining = false;
  private version = 0;
  /** When the pending decision runs out, in performance.now() time, or null. */
  private deadline: number | null = null;
  private readonly timer = el('span', { class: 'prompt__timer num', 'aria-hidden': 'true' });
  private timerLoop = 0;
  /** When the clock was last looked at, to take out the time it should stand still. */
  private clockSeen = 0;
  /** Whose Fortune card is open. */
  private reading: PlayerId | null = null;
  /** Seats auto play has taken over; their person takes them back with a button. */
  private readonly onAuto = new Set<PlayerId>();
  private readonly idle = new IdleWatch();
  private readonly listeners = new AbortController();
  private readonly autoPanel = new AutoPanel((id) => this.requestAuto(id, false));
  /** Auto play as the menu shows it: one switch for everyone who plays at this screen. */
  readonly auto = ((game: Game) => ({
    /** Nothing to switch when only bots play here, or everyone here is out. */
    get offered(): boolean {
      return !game.state.winner && game.livingHere.length > 0;
    },
    get on(): boolean {
      return game.livingHere.some((s) => game.onAuto.has(s.id));
    },
    set(on: boolean): void {
      for (const s of game.livingHere) game.requestAuto(s.id, on);
    },
    onChange: () => {},
  }))(this);

  constructor(
    private readonly host: HTMLElement,
    readonly seats: Seat[],
    readonly seed: number,
    /** Builds the 3D board, or null to use the flat 2D board. */
    make3D: (() => BoardRenderer) | null,
    private readonly onNewGame: (seats: Seat[], seed?: number) => void,
    private readonly onSetup: (seats: Seat[]) => void,
    private readonly onHub: () => void,
    private readonly online: OnlineLink | null = null,
  ) {
    this.state = online ? online.initial : createGame({ seed, players: seats.map(({ id, name, token, gear }) => ({ id, name, token, ...(gear && { gear }) })), config: { ...savedRules(), teams: seats.some((s) => s.team !== undefined) } });
    this.players = new PlayersView(this.state, seats);
    this.popups = new Popups(host);
    const me = online?.you ? seats.find((s) => s.id === online.you) : undefined;
    this.emotes = online && me ? new Emotes(host, characterOf(playerById(this.state, me.id)), (e) => online.emote(e)) : null;
    if (this.emotes && me) this.players.sayWith(me.id, (card) => this.emotes!.toggle(card));
    this.roll.onRoll = (aim) => this.act(aim ? { type: 'ROLL', playerId: this.decider, aim } : { type: 'ROLL', playerId: this.decider });

    this.idle.listen(this.listeners.signal);
    if (make3D) {
      const board = make3D();
      this.board = board;
      this.top.append(this.prompt);
      this.bottom.append(this.roll.el, this.actions, this.autoPanel.card);
      this.log.classList.add('hud__log');
      host.replaceChildren(el('main', { class: 'stage' }, board.el), el('div', { class: 'hud' }, this.players.el, this.top, this.bottom, this.log), this.toasts, this.autoPanel.warning);
      this.resizeObserver.observe(document.documentElement);
      this.resizeObserver.observe(this.players.el);
      board.onLayout = () => this.pinControls();
      this.pinObserver.observe(this.bottom);
      for (const part of [this.top, this.players.world]) this.newsObserver.observe(part);
    } else {
      const board = new BoardView();
      this.board = board;
      board.center.append(Object.assign(wordmark('sm', 'h2'), { className: 'wordmark wordmark--sm center__logo' }), this.prompt, board.dice.el, this.roll.el, this.autoPanel.card, this.actions, this.log);
      host.replaceChildren(el('main', { class: 'table' }, this.players.el, board.el), this.toasts, this.autoPanel.warning);
    }
    this.board.onTileClick = (tile, sure) => this.choose?.(tile, sure);
    this.board.onTileInspect = (tile) => {
      if (!this.popups.open) this.popups.detail(this.state, tile);
    };
  }

  /** The board on screen, for the menu's zoom controls. */
  get boardView(): BoardRenderer {
    return this.board;
  }

  /** A player someone at this screen controls: any human seat locally, only your own seat online. */
  private isLocalHuman(id: PlayerId): boolean {
    return this.online ? id === this.online.you : !this.seat(id).bot;
  }

  /** The people playing at this screen. */
  private get here(): Seat[] {
    return this.seats.filter((s) => this.isLocalHuman(s.id));
  }

  private get livingHere(): Seat[] {
    return this.here.filter((s) => !playerById(this.state, s.id).bankrupt);
  }

  /** Someone here turns auto play on or off; online the server decides and answers with the new seats. */
  private requestAuto(id: PlayerId, on: boolean): void {
    if (this.online) this.online.setAuto(on);
    else this.setAuto(id, on);
  }

  /** A seat goes on auto play or comes back. If it is that seat's turn, the bot or the person carries on from here. */
  setAuto(id: PlayerId, on: boolean): void {
    if (this.gone || this.onAuto.has(id) === on) return;
    if (on) this.onAuto.add(id);
    else this.onAuto.delete(id);
    this.players.setAuto(id, on);
    this.auto.onChange();
    if (!this.isLocalHuman(id)) return;
    this.autoPanel.show(this.here.filter((s) => this.onAuto.has(s.id)), this.here.length === 1);
    this.autoPanel.warn(null);
    if (on) {
      tips.hide();
      this.popups.dismiss?.();
    }
    const late = on && this.deadline !== null && this.deadline - performance.now() < 500;
    const who = this.seat(id).name;
    const several = this.here.length > 1;
    if (!on) this.toast(`👋 ${several ? say`Welcome back, ${who}!` : say('Welcome back!')}`);
    else this.toast(`${late ? say("⏰ Time's up!") : '🤖'} ${several ? say`Auto play is on for ${who}` : say('Auto play is on')}`);
    if (this.busy || this.waiting || this.state.pending?.playerId !== id) return;
    this.popups.close();
    this.render();
    void this.next();
  }

  /** Alone against bots or sharing a screen, nobody else keeps the time, so a long silence starts auto play here. */
  private watchIdle(): void {
    const pending = this.state.pending;
    const asked = !!this.popups.dismiss || (!this.busy && !!pending && !this.state.winner && this.isLocalHuman(pending.playerId) && !this.onAuto.has(pending.playerId));
    // With the page in the background the game itself stands still, so the wait does too.
    if (this.online || !asked || document.hidden) {
      this.idle.touch(performance.now());
      this.autoPanel.warn(null);
      return;
    }
    const left = this.idle.check(performance.now());
    if (left === 'auto') this.setAuto(this.reading ?? pending!.playerId, true);
    else this.autoPanel.warn(left === 'play' ? null : left);
  }

  /** Ends the game for good: the bots, the animations still running, the render loop and the observers. */
  dispose(): void {
    this.gone = true;
    this.listeners.abort();
    this.autoPanel.warn(null);
    this.inbox.length = 0;
    tips.hide();
    clearInterval(this.timerLoop);
    this.roll.dispose();
    this.popups.close();
    this.popups.closeDetail();
    this.results?.remove();
    this.emotes?.close();
    this.knockout?.remove();
    this.resizeObserver.disconnect();
    this.pinObserver.disconnect();
    this.newsObserver.disconnect();
    this.board.dispose?.();
  }

  /** Tells the 3D camera which part of the screen the HUD leaves free. */
  private updateInsets(): void {
    if (!this.board.setInsets) return;
    // Only a phone held upright stacks the cards above the board; wide and sideways screens keep them in the corners.
    const wide = !matchMedia('(max-width: 900px) and (orientation: portrait)').matches;
    const players = this.players.el.getBoundingClientRect();
    this.top.style.setProperty('--cards-end', `${Math.round(players.bottom)}px`);
    this.placeNews();
    const top = this.top.getBoundingClientRect();
    // Wide screens keep the cards in the corners, which the diagonal board leaves empty.
    this.board.setInsets({ left: 8, right: 8, top: Math.max(top.bottom, wide ? 0 : players.bottom) + 4, bottom: 8 });
  }

  /** The news appears below the prompt and the world event, so it never covers the score or whose turn it is. */
  private placeNews(): void {
    const ends = [this.top, this.players.world].map((part) => part.getBoundingClientRect().bottom);
    this.toasts.style.top = `${Math.round(Math.max(...ends)) + 8}px`;
  }

  /**
   * Puts the roll control on the open water inside the board, in front of the dice, and shrinks it until it
   * fits inside the lagoon's on-screen diamond, so it never covers a tile.
   */
  private pinControls(): void {
    const { screenPoint, lagoonHalf, boardHalf } = this.board;
    if (!screenPoint || !lagoonHalf) return;
    const at = (x: number, z: number) => screenPoint.call(this.board, x, 0.2, z);
    // Made for a thumb already, a phone's control hardly shrinks any further.
    const least = matchMedia(PHONE).matches ? 0.85 : 0.55;
    // Zoomed in the lagoon may be off screen, and on a phone it is too small to thumb, so the control docks at the bottom.
    const dock = () => {
      // Below the board when there is room, never wider than the gap between the screen edge and the side rail.
      const half = boardHalf ?? lagoonHalf;
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => at(x * half, z * half));
      const boardBottom = Math.max(...corners.map((p) => p.y));
      const boardLeft = Math.min(...corners.map((p) => p.x));
      const w = this.bottom.offsetWidth || 1;
      const h = this.bottom.offsetHeight || 1;
      const below = Math.min(1, (innerWidth - 150) / 220, this.board.zoomed ? Infinity : (innerHeight - boardBottom - 18) / h);
      // A phone on its side has no room below the diamond, but plenty beside its left corner.
      // An iPhone's camera takes a strip off that side, so the control goes in the middle of what is left.
      const edge = parseFloat(getComputedStyle(this.bottom).getPropertyValue('--safe-left')) || 0;
      const beside = this.board.zoomed ? 0 : Math.min(1, (boardLeft - edge - 16) / w, (innerHeight - 120) / h);
      if (beside > Math.max(below, least)) {
        this.bottom.style.left = `${(edge + boardLeft) / 2 + 4}px`;
        this.bottom.style.top = `${innerHeight / 2}px`;
        this.bottom.style.scale = String(beside);
        return;
      }
      const scale = Math.max(least, below);
      this.bottom.style.left = '50%';
      this.bottom.style.top = `${innerHeight - (h * scale) / 2 - 18}px`;
      this.bottom.style.scale = String(scale);
    };
    if (this.board.zoomed) return dock();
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
    // The control is round (a dial over a round button), so test the ellipse inside its box, not the box corners.
    const outline = Array.from({ length: 16 }, (_, i) => [Math.cos((i * Math.PI) / 8), Math.sin((i * Math.PI) / 8)]);
    let scale = 1.15;
    for (; scale > 0.45; scale -= 0.05) {
      const hw = (w * scale) / 2;
      const hh = (h * scale) / 2;
      if (outline.every(([cx, cy]) => inside(centre.x + cx * hw, centre.y + cy * hh))) break;
    }
    if (scale < least + 0.05) return dock();
    this.bottom.style.left = `${centre.x}px`;
    this.bottom.style.top = `${centre.y}px`;
    this.bottom.style.scale = String(scale);
  }

  start(): void {
    this.addLog(this.online ? say('Online game started') : say`Game started · seed ${this.seed}`);
    this.timerLoop = window.setInterval(() => {
      this.tickTimer();
      this.watchIdle();
    }, 250);
    this.render();
    this.updateInsets();
    this.prompt.replaceChildren();
    void this.open();
  }

  /** Holds the first turn until the opening shot reaches the board. */
  private async open(): Promise<void> {
    this.busy = true;
    await this.board.opened;
    // Online, the first state from the server is already waiting and starts the turn itself.
    if (this.draining || this.gone) return;
    this.busy = false;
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
    this.markReaches();
  }

  /** Keeps a crown over every tile that would win someone the match, and a note on that player's card. */
  private markReaches(): void {
    const s = this.state;
    const on = s.winner ? [] : hunters(s);
    const byTile = new Map<number, PlayerId[]>();
    for (const h of on) for (const r of h.reaches) byTile.set(r.tile, [...new Set([...(byTile.get(r.tile) ?? []), h.playerId])]);
    const key = JSON.stringify([...byTile]);
    if (key === this.crowns.key) return;
    for (const down of this.crowns.down) down();
    this.crowns = { key, down: [...byTile].map(([tile, ids]) => this.board.pin(tile, crownPin(s, ids))) };
    this.players.setReach(new Set(on.flatMap((h) => sideOf(s, h.playerId).filter((p) => !p.bankrupt).map((p) => p.id))));
  }

  /** Shows whatever the current decision needs: roll button, popup, tile picker, or a bot move. */
  private async next(): Promise<void> {
    if (this.gone) return;
    const s = this.state;
    this.unchoose();
    this.actions.replaceChildren();
    if (!this.online) this.deadline = null;
    this.auto.onChange();
    if (s.winner) {
      this.autoPanel.show([], true);
      this.roll.setEnabled(false);
      return this.finish(s);
    }
    const p = s.pending!;
    const me = playerById(s, p.playerId);
    const seat = this.seat(p.playerId);
    this.setPrompt(say`${me.name}'s turn`);

    if (this.online) {
      if (p.playerId !== this.online.you) {
        this.roll.setEnabled(false);
        this.setPrompt(seat.bot ? say`${me.name} is thinking…` : say`Waiting for ${me.name}…`);
        return;
      }
      if (this.onAuto.has(p.playerId)) {
        this.roll.setEnabled(false);
        this.setPrompt(say`Auto play is thinking for ${me.name}…`);
        return;
      }
    } else if (seat.bot || this.onAuto.has(p.playerId)) {
      this.roll.setEnabled(false);
      await sleep(BOT_THINK_MS);
      // The person may have come back while the bot was thinking.
      if (this.state === s && !this.gone && (seat.bot || this.onAuto.has(p.playerId))) void this.act(botAction(s, seat.level));
      return;
    }

    // The others wait for the dice, so rolling has a clock on one device too. Online the server keeps it.
    if (!this.online && (p.type === 'ROLL' || p.type === 'STRANDED')) {
      this.clockSeen = performance.now();
      this.deadline = this.clockSeen + TURN_MS[p.type];
      this.tickTimer();
    }
    const tip = TIP_FOR[p.type];
    // Popups are built synchronously below, so the tip lands inside the one it explains.
    if (tip) queueMicrotask(() => tips.show(tip));
    switch (p.type) {
      case 'ROLL':
        sound.play('turn');
        this.setPrompt(this.state.turn.doubles > 0 ? say`Doubles! ${me.name}, roll again` : say`${me.name}, roll the dice`);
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
        this.setPrompt(say`${me.name}, where to?`);
        this.popups.jet(
          s,
          p,
          (tile) => this.act({ type: 'PICK_TILE', playerId: p.playerId, tile }),
          () => {
            this.popups.close();
            this.setPrompt(say`${me.name}, tap a tile to fly there`);
            this.pickOnBoard(p.tiles, say('Fly'), this.smallButton(say('Roll instead'), () => this.act({ type: 'ROLL', playerId: p.playerId })));
          },
          () => this.act({ type: 'ROLL', playerId: p.playerId }),
        );
        return;
      case 'FESTIVAL':
        this.setPrompt(say`${me.name} throws a festival`);
        this.popups.festival(
          s,
          p,
          (tile) => this.act({ type: 'PICK_TILE', playerId: p.playerId, tile }),
          () => this.act({ type: 'PASS', playerId: p.playerId }),
        );
        return;
      case 'FREE_UPGRADE':
        this.setPrompt(say('Pick a country to upgrade for free'));
        this.pickOnBoard(p.tiles, say('Upgrade'), this.smallButton(say('Skip'), () => this.act({ type: 'PASS', playerId: p.playerId })));
        return;
      case 'DEAL':
        this.setPrompt(say('Trade Deal: pick a country to buy at cost'));
        this.pickOnBoard(p.tiles, say('Buy'), this.smallButton(say('Skip'), () => this.act({ type: 'PASS', playerId: p.playerId })), (t) => money(investedValue(s, t)));
        return;
      case 'TYPHOON':
        this.setPrompt(say("Typhoon: pick a rival's country to hit"));
        this.pickOnBoard(p.tiles, say('Strike'), this.smallButton(say('Skip'), () => this.act({ type: 'PASS', playerId: p.playerId })));
        return;
    }
  }

  /** The way out for someone whose match is over before the others'. */
  private get wayOut(): { label: string; run: () => void } {
    return this.online ? { label: say('LEAVE ROOM'), run: this.online.onLeave } : { label: say('TO LOBBY'), run: this.onHub };
  }

  /** The winner gets a moment on the board itself, then the results open over it. */
  private async finish(s: GameState): Promise<void> {
    if (this.results) return;
    const { playerId, team } = s.winner!;
    const winner = playerById(s, playerId);
    const outcome = outcomeFor(s, this.here.map((x) => x.id));
    this.knockout?.remove();
    this.emotes?.close();
    this.markReaches();
    this.popups.closeDetail();
    this.setPrompt(say`${team === undefined ? winner.name : TEAM[team].name} wins!`);
    preloadResults(s, outcome);
    sound.play(outcome === 'defeat' ? 'lose' : 'win');
    for (const p of s.players.filter((x) => (team === undefined ? x.id === playerId : x.team === team && !x.bankrupt))) {
      this.board.beam(p.position, TOKEN_COLOR[p.token]);
      this.board.confetti(p.position);
    }
    await sleep(1_500);
    if (this.gone || this.state !== s) return;
    this.results = new Results(this.host, s, this.tally, this.here.map((x) => x.id), {
      again: (on) => (this.online ? this.online.onAgain(on) : this.onNewGame(this.seats)),
      lobby: this.online ? this.online.onLeave : this.onHub,
      ...(this.online ? { room: this.online.onRoom } : { players: () => this.onSetup(this.seats) }),
    });
    if (this.room) this.results.setRoom(this.room, this.online?.you ?? null);
    if (this.reward) this.results.setReward(this.reward);
    else if (!this.online) void this.collect(s);
  }

  /** Online: what the match paid; it can arrive before the results are up. */
  setReward(reward: Reward): void {
    this.reward = reward;
    this.results?.setReward(reward);
  }

  /** A match on this device pays the player whose cards were in it. */
  private async collect(s: GameState): Promise<void> {
    const me = this.here[0];
    if (!me) return;
    const won = sideOf(s, s.winner!.playerId).some((p) => p.id === me.id);
    try {
      const { reward } = await wallet.run('solo', { won });
      if (reward) this.setReward(reward);
    } catch (err) {
      console.info('No coins for this match:', failureText(err));
      if ((err as { code?: string }).code === 'offline') this.results?.setReward(null);
    }
  }

  /** Applies an action, animates what happened, then moves on to the next decision. */
  async act(action: Action): Promise<void> {
    if (this.busy || this.waiting || this.gone) return;
    this.unchoose();
    tips.hide();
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
      this.toast(say("That move isn't allowed right now"));
      return;
    }
    this.busy = true;
    this.popups.close();
    this.roll.setEnabled(false);
    this.actions.replaceChildren();
    this.state = next;
    this.board.render(prev);
    await this.play(next, prev);
    if (this.gone) return;
    this.render();
    this.busy = false;
    void this.next();
  }

  /** Online: queues a state from the server and plays the queue in order. */
  receive(msg: StateMessage): void {
    if (this.gone) return;
    if (!msg.sync && msg.version <= this.version) return;
    this.inbox.push(msg);
    if (!this.draining) void this.drain();
  }

  /** Online: the server refused the last move, so offer the decision again. */
  rejected(message: string): void {
    if (!this.waiting) return;
    this.waiting = false;
    this.toast(say(message));
    void this.next();
  }

  private async drain(): Promise<void> {
    this.draining = true;
    this.busy = true;
    await this.board.opened;
    let hurried = false;
    while (this.inbox.length && !this.gone) {
      const msg = this.inbox.shift()!;
      this.popups.close();
      this.roll.setEnabled(false);
      this.actions.replaceChildren();
      this.deadline = msg.msLeft === null ? null : msg.receivedAt + msg.msLeft;
      const prev = this.state;
      const missed = msg.version > this.version && msg.state.players.some((p) => p.position !== 0);
      this.state = msg.state;
      this.version = msg.version;
      if (!msg.sync && oldNews(msg, this.inbox, performance.now())) {
        if (!hurried) this.toast(say('⏩ Catching up with the table'));
        hurried = true;
        // Not shown, but it still counts for the feats and the log.
        for (const event of msg.state.events) {
          this.tally.add(event, msg.state.round);
          const line = describe(event, msg.state);
          if (line) this.addLog(line);
        }
        this.render();
        continue;
      }
      hurried = false;
      if (msg.sync) {
        // Whatever happened in between was not seen here, so there are no feats to hand out.
        if (missed) this.tally.complete = false;
        this.render();
      }
      else {
        this.board.render(prev);
        await this.play(msg.state, prev);
        if (this.gone) return;
        this.render();
      }
    }
    this.busy = false;
    this.draining = false;
    this.waiting = false;
    void this.next();
  }

  /** Online: who is ready for another match, and who the host is. */
  setRoom(room: RoomView): void {
    this.room = room;
    this.results?.setRoom(room, this.online?.you ?? null);
  }

  /** Online: who is in the voice chat, and who is talking. */
  setCall(call: ReadonlyMap<PlayerId, Heard>): void {
    this.players.setCall(call);
  }

  /** Online: someone pulls a face. */
  showEmote(from: PlayerId, emote: Emote): void {
    const card = this.players.card(from);
    if (this.gone || !card || !this.emotes) return;
    const { name } = this.seat(from);
    sound.play('emote');
    this.emotes.show(from, name, characterOf(playerById(this.state, from)), emote, card);
    this.players.feel(from, emote);
  }

  /** Online: shows a player's connection state on their card. */
  setPresence(id: PlayerId, connected: boolean): void {
    this.players.setPresence(id, connected);
  }

  private tickTimer(): void {
    const now = performance.now();
    if (!this.online && this.deadline !== null && (document.hidden || document.querySelector(PAUSES_CLOCK))) this.deadline += now - this.clockSeen;
    this.clockSeen = now;
    const ms = this.deadline === null || this.busy ? null : this.deadline - now;
    const left = ms === null ? null : Math.ceil(ms / 1000);
    this.timer.hidden = left === null;
    this.roll.setClock(ms === null ? null : Math.max(0, ms / TURN_MS.ROLL));
    if (ms === null || left === null) return;
    // Someone aiming gets to finish the throw.
    if (!this.online && ms <= 0 && !(this.roll.holding && ms > -HOLD_GRACE_MS)) return this.setAuto(this.decider, true);
    this.timer.textContent = String(Math.max(0, left));
    this.timer.classList.toggle('is-low', left <= 5);
  }

  private async play(next: GameState, before: GameState): Promise<void> {
    let shown = false;
    this.before = before;
    this.salaryShown = false;
    const showState = () => {
      if (shown) return;
      shown = true;
      this.board.render(next);
      this.players.render(next);
    };
    for (const event of next.events) {
      this.tally.add(event, next.round);
      const line = describe(event, next);
      if (line) this.addLog(line);
      await this.animate(event, next, showState);
      if (this.gone) return;
    }
    showState();
    await this.warnReach(next, before);
  }

  /** Someone has come within one tile of winning, or has just been stopped. */
  private async warnReach(next: GameState, before: GameState): Promise<void> {
    if (next.winner) return;
    for (const r of spoiled(before, next)) {
      const { name, team } = playerById(next, r.playerId);
      this.toast(say`😮‍💨 ${team === undefined ? name : TEAM[team].name}'s ${WIN_NAME[r.reaches[0].reason]} is off`);
    }
    for (const r of newReaches(before, next)) {
      if (this.gone) return;
      const side = sideOf(next, r.playerId);
      sound.play('reach');
      const color = TOKEN_COLOR[playerById(next, r.playerId).token];
      this.players.feel(r.playerId, 'laugh');
      this.markReaches();
      for (const { tile } of r.reaches.slice(0, 4)) this.board.beam(tile, color);
      const banner = reachBanner(next, r, side.some((p) => this.isLocalHuman(p.id)));
      this.toasts.after(banner);
      await sleep(2_400);
      banner.classList.add('is-leaving');
      void sleep(300).then(() => banner.remove());
    }
  }

  private async animate(e: GameEvent, next: GameState, showState: () => void): Promise<void> {
    const name = (id: PlayerId) => playerById(next, id).name;
    switch (e.type) {
      case 'ROLLED':
        this.setPrompt(e.roll.aim ? say`${name(e.playerId)} rolls (aiming ${e.roll.aim === 'odd' ? say('ODD') : say('EVEN')})…` : say`${name(e.playerId)} rolls…`);
        return this.board.rollDice(e.roll.dice, playerById(next, e.playerId).gear?.die);
      case 'MOVED': {
        const tile = BOARD[e.to];
        if ('id' in tile) preloadLandmark(tile.id);
        else if (isCorner(tile.kind)) preloadCorner(tile.kind);
        if (e.via !== 'roll') sound.play('fly');
        return e.via === 'roll' ? this.walk(e, next) : this.board.fly(e.playerId, e.to);
      }
      case 'TURN_STARTED':
        return;
      // These can come between the throw and the walk, before the new state may be shown.
      case 'DIE_BONUS':
        sound.play('coin');
        this.players.feel(e.playerId, 'happy');
        this.players.floatCash(e.playerId, e.amount);
        this.toast(say`🎲 ${DICE[e.die].ability?.title ?? DICE[e.die].name} pays ${name(e.playerId)} ${money(e.amount)}`);
        return sleep(400);
      case 'LUCK':
        return this.showLuck(e, next);
    }
    showState();
    if (e.type !== 'SALARY') for (const [id, f] of feelings(e)) this.players.feel(id, f);
    switch (e.type) {
      case 'SALARY':
        if (!this.salaryShown) return this.paySalary(e.playerId, e.amount, playerById(next, e.playerId).position);
        this.salaryShown = false;
        return;
      case 'CASH':
        this.players.floatCash(e.playerId, e.amount);
        return sleep(300);
      case 'BOUGHT':
      case 'BUILT':
        sound.play('buy');
        this.board.flash(e.tile);
        this.players.floatCash(e.playerId, -e.cost);
        if (e.cost) this.board.coins(e.playerId, 'bank');
        if (WONDER_TILES.includes(e.tile)) return this.showTourism(e.playerId, next);
        await sleep(450);
        return this.checkSets(e.tile, next);
      case 'RENT_PAID':
        if (!e.covered && this.isLocalHuman(e.playerId) && !this.onAuto.has(e.playerId)) tips.show('rent');
        sound.play('rent');
        this.board.flash(e.tile);
        if (e.covered !== e.amount) this.board.coins(e.playerId, e.ownerId);
        this.players.floatCash(e.playerId, (e.covered ?? 0) - e.amount);
        this.players.floatCash(e.ownerId, e.amount);
        if (e.covered) this.board.coins('bank', e.ownerId);
        this.toast(e.covered ? say`🏦 ${name(e.playerId)} can't pay. The bank adds ${money(e.covered)}, so ${name(e.ownerId)} gets all ${money(e.amount)}` : say`${name(e.playerId)} paid ${money(e.amount)} rent to ${name(e.ownerId)}`);
        this.showPin(e.tile, moneyPin(-e.amount, say('Rent'), rentTimes(this.before, e.tile)), 1_300);
        // Rooms count on these times.
        return sleep(e.covered ? 2_000 : 900);
      case 'FREE_STAY':
        this.board.flash(e.tile);
        this.toast(say`🤝 ${name(e.playerId)} stays at ${name(e.ownerId)}'s place for free`);
        return sleep(600);
      case 'LIFELINE':
        sound.play('coin');
        this.board.coins(e.partnerId, e.playerId);
        this.players.floatCash(e.partnerId, -e.amount);
        this.players.floatCash(e.playerId, e.amount);
        this.toast(say`🛟 ${name(e.partnerId)} covers ${money(e.amount)} for ${name(e.playerId)}. That works once a match`);
        return sleep(1_000);
      case 'TAKEOVER':
        sound.play('takeover');
        this.board.flash(e.tile);
        this.board.coins(e.playerId, e.fromId);
        this.players.floatCash(e.playerId, -e.cost);
        this.players.floatCash(e.fromId, e.cost);
        this.toast(say`${name(e.playerId)} took over ${tileName(e.tile)}!`);
        await sleep(700);
        return this.checkSets(e.tile, next);
      case 'TAKEOVER_BLOCKED':
        this.toast(say`🛡️ ${name(e.ownerId)}'s shield blocked the takeover`);
        return sleep(700);
      case 'DEAL':
        sound.play('buy');
        this.board.flash(e.tile);
        this.board.coins(e.playerId, e.fromId);
        this.players.floatCash(e.playerId, -e.cost);
        this.players.floatCash(e.fromId, e.cost);
        this.toast(say`🤝 ${name(e.playerId)} bought ${tileName(e.tile)} in a Trade Deal`);
        await sleep(700);
        return this.checkSets(e.tile, next);
      case 'DEMOLISHED':
        sound.play('takeover');
        this.board.flash(e.tile);
        this.toast(say`🌀 Typhoon hit ${tileName(e.tile)}`);
        return sleep(700);
      case 'GIFT':
        sound.play('coin');
        this.board.coins(e.fromId, e.playerId);
        this.players.floatCash(e.fromId, (e.covered ?? 0) - e.amount);
        this.players.floatCash(e.playerId, e.amount);
        return sleep(400);
      case 'INSURANCE_GAINED':
        this.toast(say`🧳 ${name(e.playerId)} is insured for the next rent`);
        return sleep(400);
      case 'RENT_WAIVED':
        this.board.flash(e.tile);
        this.toast(say`🧳 Insurance paid ${name(e.playerId)}'s ${money(e.amount)} rent`);
        return sleep(700);
      case 'SKILL':
        if (e.skill === 'HOMECOMING') {
          sound.play('coin');
          this.players.floatCash(e.playerId, e.amount);
        }
        this.toast(`${SKILL_ICON[e.skill]} ${e.skill === 'HOMECOMING' ? say`${SKILL_TEXT[e.skill].title} paid ${name(e.playerId)} ${money(e.amount)}` : say`${SKILL_TEXT[e.skill].title} saved ${name(e.playerId)} ${money(e.amount)}`}`);
        return sleep(400);
      case 'WORLD_EVENT': {
        sound.play('turn');
        const shown = this.popups.worldEvent(e.event, next.round);
        if (this.seats.some((seat) => this.isLocalHuman(seat.id))) tips.show('world');
        return shown;
      }
      case 'WORLD_EVENT_ENDED':
        this.toast(say`${WORLD_TEXT[e.event].title} is over`);
        return sleep(400);
      case 'FESTIVAL':
        sound.play('festival');
        this.board.confetti(e.tile);
        return this.showCorner('festival', e.playerId, next, say`Festival in ${tileName(e.tile)}!`, say`Rent there is now ×${e.multiplier}`);
      case 'FORTUNE': {
        sound.play('fortune');
        // Online games can't wait on one player's click, so the card always closes on its own there.
        const alone = !!this.online || this.seat(e.playerId).bot || this.onAuto.has(e.playerId);
        const card = this.popups.fortune(e.card, name(e.playerId), alone);
        if (this.isLocalHuman(e.playerId) && !this.onAuto.has(e.playerId)) tips.show('fortune');
        this.reading = e.playerId;
        await card;
        this.reading = null;
        return;
      }
      case 'TAX_PAID':
        sound.play('rent');
        this.players.floatCash(e.playerId, -e.amount);
        this.board.coins(e.playerId, 'bank');
        this.toast(say`💰 ${name(e.playerId)} paid ${money(e.amount)} tax`);
        return sleep(500);
      case 'STRANDED':
        sound.play('stranded');
        return this.showCorner('island', e.playerId, next, say`${name(e.playerId)} is stranded!`, e.turns === 1 ? say('Off again after one turn') : say`Up to ${e.turns} turns on the island`);
      case 'ESCAPED':
        this.toast(say`⛵ ${name(e.playerId)} sailed away`);
        return sleep(400);
      case 'JET_READY':
        return this.showCorner('jet', e.playerId, next, say`${name(e.playerId)} has a jet!`, say('Next turn: fly anywhere'));
      case 'SOLD':
        this.board.flash(e.tile);
        this.players.floatCash(e.playerId, e.amount);
        return sleep(350);
      case 'INHERITED': {
        sound.play('takeover');
        for (const t of e.tiles) this.board.flash(t);
        this.board.coins(e.fromId, e.playerId);
        this.toast(say`🗝️ ${name(e.playerId)} gets ${e.tiles.length === 1 ? tileName(e.tiles[0]) : say`all ${e.tiles.length} places`} of ${name(e.fromId)}`);
        await sleep(1_200);
        const sets = new Map(e.tiles.map((t) => setCompleted(this.before, next, t)).flatMap((x) => (x ? [[x.group, x] as const] : [])));
        // Several sets at once get one party, for the dearest.
        const set = [...sets.values()].pop();
        return set && this.celebrateSet(e.playerId, set, next);
      }
      case 'BANKRUPT':
        sound.play('bankrupt');
        this.toast(say`💸 ${name(e.playerId)} went bankrupt`);
        await sleep(900);
        return this.tellKnockout(e.playerId, next);
      default:
        return;
    }
  }

  /** Luck strikes: the character takes the screen for a moment. Rooms count on it being 1.5 seconds. */
  private async showLuck(e: Extract<GameEvent, { type: 'LUCK' }>, next: GameState): Promise<void> {
    sound.play('reach');
    this.players.feel(e.playerId, 'laugh');
    if (e.luck === 'ROYAL_PAYDAY' || e.luck === 'LUCKY_PAW' || e.luck === 'TREASURE_TIDE') this.players.floatCash(e.playerId, e.amount);
    const banner = luckBanner(e, playerById(next, e.playerId));
    this.toasts.after(banner);
    await sleep(1_500);
    banner.classList.add('is-leaving');
    void sleep(300).then(() => banner.remove());
  }

  /** A corner's own banner crosses the screen; a little quicker for the others' turns. */
  private async showCorner(corner: Corner, id: PlayerId, next: GameState, title: string, sub: string): Promise<void> {
    const banner = cornerBanner(corner, playerById(next, id), title, sub);
    this.toasts.after(banner);
    await sleep(this.isLocalHuman(id) ? 1_700 : 1_200);
    banner.classList.add('is-leaving');
    void sleep(300).then(() => banner.remove());
  }

  /** Someone at this screen is out: they hear it properly. Online the others can't wait for them to read. */
  private async tellKnockout(id: PlayerId, next: GameState): Promise<void> {
    if (next.winner || !this.isLocalHuman(id) || this.gone) return;
    const card = knockedOut(this.host, next, playerById(next, id), this.here.length === 1, this.wayOut);
    this.knockout = card.el;
    if (this.online) return;
    await Promise.race([card.closed, sleep(this.onAuto.has(id) ? 3_000 : 15_000)]);
    card.el.remove();
  }

  /** Shows where the roll leads, then walks there; salary is paid as the token passes START, not at the end. */
  private async walk(e: Extract<GameEvent, { type: 'MOVED' }>, next: GameState): Promise<void> {
    const steps = (e.to - e.from + BOARD.length) % BOARD.length;
    const landing = landingOn(this.before, e.playerId, e.to);
    const unpin = this.board.pin(e.to, targetPin(steps, e.to, landing));
    const path = Array.from({ length: steps - 1 }, (_, i) => (e.from + i + 1) % BOARD.length);
    this.board.target(e.to, landing.tone === 'rent' ? '#ff4d4f' : '#ffc61a', path);
    sound.play('target');
    await sleep(this.isLocalHuman(e.playerId) ? 750 : 500);
    const salary = next.events.find((x) => x.type === 'SALARY' && x.playerId === e.playerId);
    const onStart =
      e.passedStart && salary?.type === 'SALARY'
        ? () => {
            this.salaryShown = true;
            return this.paySalary(e.playerId, salary.amount, 0);
          }
        : undefined;
    if (!this.gone) await this.board.walk(e.playerId, e.to, onStart);
    unpin();
    this.board.target(null);
  }

  /** START pays out: light, a fountain of coins and the amount, right where the player stands. */
  private async paySalary(id: PlayerId, amount: number, tile: number): Promise<void> {
    sound.play('salary');
    this.players.feel(id, 'happy');
    this.board.flash(tile);
    this.board.beam(tile, '#ffd34d');
    this.board.fountain(tile, id);
    this.showPin(tile, moneyPin(amount, amount > ECONOMY.salary ? say('Gold Rush salary') : say('Salary'), amount / ECONOMY.salary), 1_500);
    this.players.floatCash(id, amount);
    this.players.setCash(id, playerById(this.before, id).cash + amount);
    await sleep(850);
  }

  private showPin(tile: number, node: HTMLElement, ms: number): void {
    const unpin = this.board.pin(tile, node);
    void sleep(ms).then(unpin);
  }

  /** After a country changes hands: someone may have completed a colour set, or lost one. */
  private async checkSets(tile: number, next: GameState): Promise<void> {
    const loser = setBroken(this.before, next, tile);
    if (loser) this.toast(say`💔 ${playerById(next, loser).name} lost a colour set: rent there is back to normal`);
    const set = setCompleted(this.before, next, tile);
    if (set) await this.celebrateSet(next.properties[tile].owner, set, next);
  }

  /** One player holds a whole colour: its tiles light up in turn, the new rents show, and the banner lands. */
  private async celebrateSet(id: PlayerId, set: ColourSet, next: GameState): Promise<void> {
    const player = playerById(next, id);
    const color = TOKEN_COLOR[player.token];
    this.setPrompt(say`${player.team === undefined ? player.name : TEAM[player.team].name} has a colour monopoly!`);
    sound.play('set');
    // On a phone the tiles are too close together for all the rents at once, so each takes its turn.
    const small = matchMedia('(max-width: 820px), (max-height: 430px)').matches;
    for (const tile of set.tiles) {
      if (this.gone) return;
      this.board.beam(tile, color);
      this.board.confetti(tile);
      const rent = rentFor(next, tile);
      this.showPin(tile, rentPin(rent / ECONOMY.groupRentMultiplier, rent), small ? 640 : 2_900);
      await sleep(small ? 640 : 230);
    }
    const banner = setBanner(next, id, set);
    this.toasts.after(banner);
    await sleep(2_300);
    banner.classList.add('is-leaving');
    void sleep(300).then(() => banner.remove());
  }

  /** A bought Wonder builds up all of its owner's: they light up together, and the fourth gets a party. */
  private async showTourism(id: PlayerId, next: GameState): Promise<void> {
    const held = wondersOwned(next, id);
    const { team, name: own } = playerById(next, id);
    const name = team === undefined ? own : TEAM[team].name;
    const mine = WONDER_TILES.filter((t) => heldBySide(next, id, t));
    if (held < 4) {
      if (held > 1) for (const t of mine) this.board.flash(t);
      this.toast(`${'★'.repeat(held)} ${TOURISM_NAME[held]}: ${say`${name}'s Wonders now charge ${money(ECONOMY.wonderRent[held])}`}`);
      return sleep(held > 1 ? 1_100 : 700);
    }
    this.setPrompt(say`${name} has a ${TOURISM_NAME[4]}!`);
    sound.play('festival');
    for (const t of mine) {
      if (this.gone) return;
      this.board.confetti(t);
      await sleep(420);
    }
    await sleep(1_500);
  }

  private setPrompt(text: string): void {
    this.prompt.replaceChildren(el('span', { class: 'prompt__ribbon' }, text, this.timer));
    this.tickTimer();
  }

  /** What a click on an offered tile does, while tiles are offered. */
  private choose: ((tile: number, sure: boolean) => void) | null = null;
  /** Takes down the pin over the tile that was tapped. */
  private unchoose = (): void => {};

  /**
   * Offers tiles on the board itself. A mouse picks at once; a tap first names the tile it hit, and a second tap or
   * the button settles it. The list is there for the keyboard and shows only while it has the focus.
   */
  private pickOnBoard(tiles: number[], verb: string, other: HTMLElement, note: (tile: number) => string | null = () => null): void {
    const zoom = this.board.zoom ?? 1;
    // Nothing on offer may lie outside the screen.
    if (zoom > 1) this.board.setZoom?.(1);
    this.render(tiles);
    const go = el('button', { class: 'btn btn--small picker__go', type: 'button', hidden: '' });
    const select = el('select', { class: 'picker', 'aria-label': say('Choose a tile') }, ...tiles.map((t) => el('option', { value: String(t) }, [tileName(t), note(t)].filter(Boolean).join(' · '))));
    let chosen = -1;
    let unpin = (): void => {};
    const settle = (tile: number): void => {
      this.unchoose();
      if (zoom > 1) this.board.setZoom?.(zoom);
      void this.act({ type: 'PICK_TILE', playerId: this.decider, tile });
    };
    const mark = (tile: number): void => {
      chosen = tile;
      unpin();
      unpin = this.board.pin(tile, choicePin(tile, note(tile)));
      this.board.target(tile);
      select.value = String(tile);
      go.textContent = `${verb}: ${tileName(tile)}`;
      go.hidden = false;
    };
    this.unchoose = () => {
      this.unchoose = () => {};
      this.choose = null;
      this.bottom.classList.remove('is-picking');
      unpin();
      this.board.target(null);
    };
    this.choose = (tile, sure) => {
      if (sure || tile === chosen) return settle(tile);
      tips.hide();
      sound.play('target');
      mark(tile);
    };
    go.addEventListener('click', () => settle(chosen));
    select.addEventListener('change', () => mark(Number(select.value)));
    select.addEventListener('focus', () => chosen < 0 && mark(Number(select.value)));
    this.actions.append(select, go, other);
    this.bottom.classList.add('is-picking');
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
