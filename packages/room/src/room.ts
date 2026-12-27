import { RuleError, botAction, createGame, defaultAction, isCountry, newReaches, ownsGroup, step, tileAt } from '@dicenasty/engine';
import type { Action, GameEvent, GameState, PendingDecision, PlayerId, TokenId } from '@dicenasty/engine';
import { EMOTES, MAX_SIGNAL, REMATCH_MS, SEAT_IDS, SEAT_TOKENS, TOKEN_NAME, dealTokens } from './protocol.js';
import type { ClientMessage, RoomView, ServerMessage } from './protocol.js';
import type { Luggage } from './profile.js';
import { cleanName } from './profile.js';

/** Pause before a bot (or an absent player) moves, after the clients finish animating. */
export const BOT_THINK_MS = 700;

/** Time for the opening shot at the start of a match, before the first turn's clock starts. */
export const OPENING_MS = 5_500;

/** How long a dropped player's turn waits for them before the autopilot takes over. */
export const GRACE_MS = 10_000;

/**
 * Decisions in a row a connected player lets run out before the server plays for them until they are back.
 * Not rolling at all counts as away at once: nothing happens on the board until somebody rolls.
 */
export const MISSES_TO_AUTO = 2;
const mustRoll = (type: PendingDecision['type']): boolean => type === 'ROLL' || type === 'STRANDED';

/** One emote per player in this time; more are dropped. */
export const EMOTE_GAP_MS = 1_200;

/** Time a connected player gets for each kind of decision before the server plays the default. */
export const TURN_MS: Record<PendingDecision['type'], number> = {
  ROLL: 20_000,
  STRANDED: 20_000,
  BUY: 20_000,
  UPGRADE: 20_000,
  TAKEOVER: 20_000,
  JET: 25_000,
  FESTIVAL: 25_000,
  FREE_UPGRADE: 25_000,
  DEAL: 25_000,
  TYPHOON: 25_000,
};

/** How long a Fortune Card or a world event stays up when nobody taps it away: enough to read it without hurry. */
export const READ_MS = 5_000;

/** How long clients show a stroke of luck. */
export const LUCK_MS = 1_500;

/** Rough length of the client animation for one event at normal speed, so timers start when the popup does. */
function eventMs(e: GameEvent): number {
  switch (e.type) {
    case 'ROLLED':
      return 1_400;
    case 'MOVED':
      return e.via === 'roll' ? 950 + ((e.to - e.from + 32) % 32) * 220 : 1_200;
    case 'SALARY':
      return 850;
    case 'FORTUNE':
    case 'WORLD_EVENT':
      return READ_MS + 200;
    case 'BANKRUPT':
      return 900;
    case 'RENT_PAID':
      return e.covered ? 2_000 : 900;
    case 'TAKEOVER':
    case 'TAKEOVER_BLOCKED':
    case 'DEAL':
    case 'DEMOLISHED':
    case 'RENT_WAIVED':
    case 'FREE_STAY':
      return 700;
    case 'LIFELINE':
      return 1_100;
    // The card's banner crosses the screen.
    case 'LUCK':
      return LUCK_MS;
    // The corner's banner crosses the screen.
    case 'FESTIVAL':
    case 'STRANDED':
    case 'JET_READY':
      return 1_700;
    case 'INHERITED':
      return 1_300;
    case 'TAX_PAID':
    case 'BOUGHT':
    case 'BUILT':
      return 500;
    case 'TURN_STARTED':
      return 0;
    default:
      return 350;
  }
}

/** How long clients celebrate a colour set, or a Wonder that makes the others grow. */
const SET_MS = 4_200;
const WONDER_MS = 700;
/** The warning that someone is one tile from winning. */
const REACH_MS = 2_600;

function purchaseMs(e: GameEvent, before: GameState, after: GameState): number {
  if (e.type === 'INHERITED') {
    const groups = new Set(e.tiles.map(tileAt).filter(isCountry).map((t) => t.group));
    return [...groups].some((g) => ownsGroup(after, e.playerId, g) && !ownsGroup(before, e.playerId, g)) ? SET_MS : 0;
  }
  if (e.type !== 'BOUGHT' && e.type !== 'TAKEOVER' && e.type !== 'DEAL') return 0;
  const tile = tileAt(e.tile);
  if (tile.kind === 'wonder') return WONDER_MS;
  const owner = after.properties[e.tile]?.owner;
  if (!isCountry(tile) || !owner) return 0;
  return ownsGroup(after, owner, tile.group) && !ownsGroup(before, owner, tile.group) ? SET_MS : 0;
}

export const animationMs = (before: GameState, after: GameState): number =>
  300 + newReaches(before, after).length * REACH_MS + after.events.reduce((sum, e) => sum + eventMs(e) + purchaseMs(e, before, after), 0);

export interface SeatData {
  id: PlayerId;
  token: TokenId;
  name: string;
  /** The browser tab holding this seat, or null while it is open. */
  cid: string | null;
  connected: boolean;
  /** When the tab dropped, or null while connected. */
  goneAt: number | null;
  /** On auto play: the server moves for them until they take the seat back. Missing in rooms saved before this existed. */
  auto?: boolean;
  /** Decisions in a row that ran out of time. */
  missed?: number;
  /** After a match: ready for the next one. */
  again?: boolean;
  /** Their number in the voice chat while they are in it. */
  voice?: number | null;
  /** Their microphone is off. */
  muted?: boolean;
}

/** What someone in the room owns: what they bring to each seat, and where their coins go. */
export interface Belongings extends Luggage {
  /** The server's name for their profile. It stays on the server. */
  wallet: string;
}

/** A match someone finished and should be paid for. */
export interface Payout {
  cid: string;
  wallet: string;
  won: boolean;
  /** Against at least one other person. */
  online: boolean;
}

/** Everything a room needs to survive a restart; kept in Durable Object storage as is. */
export interface RoomData {
  code: string;
  phase: 'lobby' | 'playing' | 'over';
  hostCid: string | null;
  seatCount: number;
  /** 2v2. Missing in rooms saved before this existed. */
  teams?: boolean;
  /** No abilities. Missing in rooms saved before this existed. */
  classic?: boolean;
  seats: SeatData[];
  /** By browser tab. */
  belongings?: Record<string, Belongings>;
  /** The match on screen has been paid out. */
  paid?: boolean;
  /** How many times someone has joined the voice chat; the last number handed out. */
  calls?: number;
  game: GameState | null;
  /** Seats the server plays this game. */
  bots: PlayerId[];
  version: number;
  /** Until when clients are still animating the last state. */
  busyUntil: number;
  /** When the pending human decision times out. */
  deadline: number | null;
  /** When `tick` has work to do next, or null. */
  wakeAt: number | null;
}

/** A message for one client (by cid) or for everyone in the room ('*'). */
export interface Out {
  to: string;
  msg: ServerMessage;
}

/** Hides the RNG state so a client can't predict upcoming dice. */
/** Hides what clients must not know: the dice stream and the order of undrawn Fortune cards and world events. */
const redact = (game: GameState): GameState => ({
  ...game,
  rng: 0,
  fortune: { deck: [], next: 0 },
  world: { ...game.world, deck: [], next: 0 },
});

/**
 * One online room, free of any server API: the Durable Object feeds it joins, leaves, messages and clock
 * ticks, and delivers the messages it returns. The engine stays the only judge of what a move does.
 */
export class RoomCore {
  /** When each seat last pulled a face; not worth saving. */
  private readonly emotedAt = new Map<PlayerId, number>();

  constructor(readonly data: RoomData) {}

  static create(code: string): RoomCore {
    return new RoomCore({
      code,
      phase: 'lobby',
      hostCid: null,
      seatCount: 2,
      teams: false,
      seats: SEAT_IDS.map((id, i) => ({ id, token: SEAT_TOKENS[i], name: TOKEN_NAME[SEAT_TOKENS[i]], cid: null, connected: false, goneAt: null })),
      game: null,
      bots: [],
      version: 0,
      busyUntil: 0,
      deadline: null,
      wakeAt: null,
    });
  }

  view(): RoomView {
    const d = this.data;
    const host = d.seats.find((s) => s.cid && s.cid === d.hostCid);
    return {
      code: d.code,
      phase: d.phase,
      seatCount: d.seatCount,
      host: host?.id ?? null,
      teams: !!d.teams,
      classic: !!d.classic,
      seats: d.seats.map((s) => ({
        id: s.id,
        token: s.token,
        name: s.name,
        kind: d.phase !== 'lobby' && d.bots.includes(s.id) ? 'bot' : s.cid ? 'human' : 'open',
        connected: s.connected,
        auto: !!s.auto,
        again: !!s.again,
        gear: this.gearOf(s),
        voice: s.connected ? (s.voice ?? null) : null,
        muted: s.connected && s.voice != null && !!s.muted,
      })),
    };
  }

  private gearOf(s: SeatData) {
    return s.cid ? this.data.belongings?.[s.cid]?.gear[s.token] : undefined;
  }

  /** Someone's profile was read: what they own counts from the next match on. */
  setBelongings(cid: string, belongings: Belongings): Out[] {
    if (!this.seatOf(cid)) return [];
    (this.data.belongings ??= {})[cid] = belongings;
    return [this.roomOut()];
  }

  /** Gives everyone the explorer they picked, as far as nobody before them did. Between matches only: a match keeps who plays what. */
  private dealTokens(): void {
    const { seats, belongings } = this.data;
    const tokens = dealTokens(seats.map((s) => (s.cid ? belongings?.[s.cid]?.token : undefined)));
    seats.forEach((s, i) => {
      if (s.name === TOKEN_NAME[s.token]) s.name = TOKEN_NAME[tokens[i]];
      s.token = tokens[i];
    });
  }

  /** Who to pay for the match that has just ended; empty at any other time, and only filled once. */
  takePayouts(): Payout[] {
    const d = this.data;
    const winner = d.game?.winner;
    if (d.phase !== 'over' || !winner || d.paid) return [];
    d.paid = true;
    const people = d.seats.filter((s) => s.cid && !d.bots.includes(s.id) && d.game!.players.some((p) => p.id === s.id));
    const walletOf = (s: SeatData) => d.belongings?.[s.cid!]?.wallet;
    // Two tabs with one profile are one person, paid once.
    const online = new Set(people.map((s) => walletOf(s) ?? s.cid)).size > 1;
    const out = new Map<string, Payout>();
    for (const s of people) {
      const wallet = walletOf(s);
      // Whoever left early gets nothing, but still counts as someone the others played against.
      if (!s.connected || !wallet) continue;
      const me = d.game!.players.find((p) => p.id === s.id)!;
      const won = winner.team === undefined ? winner.playerId === s.id : winner.team === me.team;
      if (won || !out.has(wallet)) out.set(wallet, { cid: s.cid!, wallet, won, online });
    }
    return [...out.values()];
  }

  private seatOf(cid: string) {
    return this.data.seats.find((s) => s.cid === cid);
  }

  /** A tab connects (or reconnects with the cid it kept). */
  join(cid: string, name: unknown, now: number): Out[] {
    const d = this.data;
    let seat = this.seatOf(cid);
    if (!seat && d.phase === 'lobby') {
      seat = d.seats.find((s) => !s.cid);
      if (seat) {
        seat.cid = cid;
        seat.name = cleanName(name) || TOKEN_NAME[seat.token];
        d.seatCount = Math.max(d.seatCount, d.seats.indexOf(seat) + 1);
      }
    }
    if (seat) {
      seat.connected = true;
      seat.goneAt = null;
    }
    if (seat && !d.hostCid) d.hostCid = cid;

    if (d.phase === 'playing') {
      // A returning player takes their turn back, with whatever time it had left.
      if (seat && d.game?.pending?.playerId === seat.id) {
        if (d.deadline === null) this.schedule(d.busyUntil, now);
        else d.wakeAt = d.deadline;
      } else if (d.wakeAt === null) this.schedule(d.busyUntil, now);
    }
    const out: Out[] = [{ to: cid, msg: { t: 'welcome', you: seat?.id ?? null } }, this.roomOut()];
    if (d.game) out.push({ to: cid, msg: this.stateMsg(now, true) });
    return out;
  }

  /** A tab's last socket closed. */
  leave(cid: string, now: number): Out[] {
    const d = this.data;
    const seat = this.seatOf(cid);
    if (!seat) return [];
    seat.connected = false;
    seat.goneAt = now;
    // Their page joins again when it is back.
    seat.voice = null;
    if (d.phase === 'lobby') {
      seat.cid = null;
      seat.name = TOKEN_NAME[seat.token];
    }
    if (d.hostCid === cid) d.hostCid = d.seats.find((s) => s.cid && s.connected)?.cid ?? (d.phase === 'lobby' ? null : cid);
    if (d.phase === 'playing' && d.game?.pending?.playerId === seat.id && d.deadline !== null) d.wakeAt = Math.min(d.deadline, now + GRACE_MS);
    if (!d.seats.some((s) => s.connected)) d.wakeAt = null;
    // The others may have been waiting for just this answer.
    if (d.phase === 'over') {
      seat.again = false;
      return this.rematch(now);
    }
    return [this.roomOut()];
  }

  message(cid: string, msg: ClientMessage, now: number): Out[] {
    const d = this.data;
    const seat = this.seatOf(cid);
    const isHost = !!seat && d.hostCid === cid;
    const fail = (message: string): Out[] => [{ to: cid, msg: { t: 'error', message } }];
    switch (msg?.t) {
      case 'rename':
        if (!seat || d.phase !== 'lobby') return [];
        seat.name = cleanName(msg.name) || TOKEN_NAME[seat.token];
        return [this.roomOut()];
      case 'seats': {
        if (!isHost || d.phase !== 'lobby') return fail('Only the host can change seats');
        const lastTaken = d.seats.reduce((max, s, i) => (s.cid ? i + 1 : max), 0);
        const count = Number(msg.count);
        if (d.teams) return fail('Duo needs all four seats');
        if (!Number.isInteger(count) || count < 2 || count > 4 || count < lastTaken) return fail('Those seats are taken');
        d.seatCount = count;
        return [this.roomOut()];
      }
      case 'teams':
        if (!isHost || d.phase !== 'lobby') return fail('Only the host can change the mode');
        d.teams = msg.on === true;
        if (d.teams) d.seatCount = 4;
        return [this.roomOut()];
      case 'classic':
        if (!isHost || d.phase !== 'lobby') return fail('Only the host can change the rules');
        d.classic = msg.on === true;
        return [this.roomOut()];
      case 'sit': {
        const to = d.seats.find((s) => s.id === msg.seat);
        if (!seat || !to || to === seat || d.phase !== 'lobby') return [];
        if (to.cid && !isHost) return fail('That seat is taken');
        const { cid: theirCid, name: theirName, connected, goneAt, voice, muted } = to;
        // A name typed by a person moves with them; an open seat keeps the explorer's own.
        const keep = (name: string, from: SeatData, at: SeatData) => (name === TOKEN_NAME[from.token] ? TOKEN_NAME[at.token] : name);
        Object.assign(to, { cid: seat.cid, name: keep(seat.name, seat, to), connected: seat.connected, goneAt: seat.goneAt, voice: seat.voice, muted: seat.muted });
        Object.assign(seat, { cid: theirCid, name: theirCid ? keep(theirName, to, seat) : TOKEN_NAME[seat.token], connected, goneAt, voice, muted });
        d.seatCount = Math.max(d.seatCount, d.seats.indexOf(to) + 1);
        const moved: Out[] = [{ to: cid, msg: { t: 'welcome', you: to.id } }];
        if (theirCid) moved.push({ to: theirCid, msg: { t: 'welcome', you: seat.id } });
        return [...moved, this.roomOut()];
      }
      case 'start':
        if (!isHost || d.phase !== 'lobby') return fail('Only the host can start the game');
        return this.start(now);
      case 'rematch':
        if (!seat || d.phase !== 'over') return [];
        seat.again = msg.on !== false;
        return this.rematch(now);
      case 'emote': {
        if (!seat || d.phase === 'lobby' || d.bots.includes(seat.id) || !EMOTES.includes(msg.emote)) return [];
        if (now - (this.emotedAt.get(seat.id) ?? -Infinity) < EMOTE_GAP_MS) return [];
        this.emotedAt.set(seat.id, now);
        return [{ to: '*', msg: { t: 'emote', from: seat.id, emote: msg.emote } }];
      }
      case 'voice':
        if (!seat) return [];
        // A new number each time, so nobody mistakes a fresh page for the link they had with the old one.
        seat.voice = msg.on === true ? (d.calls = (d.calls ?? 0) + 1) : null;
        seat.muted = msg.muted === true;
        return [this.roomOut()];
      case 'mute': {
        const muted = msg.on === true;
        if (seat?.voice == null || !!seat.muted === muted) return [];
        seat.muted = muted;
        return [this.roomOut()];
      }
      case 'rtc': {
        const to = d.seats.find((s) => s.cid && s.connected && s.voice != null && s.voice === msg.to);
        if (!seat?.voice || !to?.cid || to === seat || msg.data === undefined || JSON.stringify(msg.data).length > MAX_SIGNAL) return [];
        return [{ to: to.cid, msg: { t: 'rtc', from: seat.voice, data: msg.data } }];
      }
      case 'lobby':
        if (d.phase !== 'over') return [];
        if (!isHost) return fail('Only the host can change the players');
        d.phase = 'lobby';
        d.game = null;
        d.bots = [];
        d.deadline = d.wakeAt = null;
        this.clearSeats();
        return [this.roomOut()];
      case 'action': {
        const game = d.game;
        if (d.phase !== 'playing' || !game?.pending || !seat) return [];
        if (game.pending.playerId !== seat.id || d.bots.includes(seat.id)) return fail("It isn't your turn");
        const action = msg.action;
        if (!action || action.playerId !== seat.id) return fail("That move isn't allowed right now");
        const back = !!seat.auto;
        const outs = this.apply(action, now, fail);
        if (outs[0]?.msg.t === 'error') return outs;
        // Someone who moves is clearly here.
        seat.auto = false;
        seat.missed = 0;
        return back ? [this.roomOut(), ...outs] : outs;
      }
      case 'auto':
        if (!seat || d.phase !== 'playing' || d.bots.includes(seat.id)) return [];
        return this.setAuto(seat, msg.on === true, now);
      default:
        return [];
    }
  }

  /** Runs whatever is due: a bot's move, an absent player's autopilot, or a timed-out decision. */
  tick(now: number): Out[] {
    const d = this.data;
    if (d.phase === 'over' && d.wakeAt !== null && now >= d.wakeAt) return this.startAgain(now);
    const game = d.game;
    if (d.phase !== 'playing' || !game?.pending || d.wakeAt === null || now < d.wakeAt) return [];
    const id = game.pending.playerId;
    const seat = this.seatById(id);
    let away = d.bots.includes(id) || !seat.connected || !!seat.auto;
    if (!away && (d.deadline === null || now < d.deadline)) {
      d.wakeAt = d.deadline;
      return [];
    }
    const outs: Out[] = [];
    if (!away) {
      seat.missed = (seat.missed ?? 0) + 1;
      if (seat.missed >= MISSES_TO_AUTO || mustRoll(game.pending.type)) {
        away = seat.auto = true;
        outs.push(this.roomOut());
      }
    }
    // Absent players get the bot's judgement; a present player who ran out of time gets the safe default.
    return [...outs, ...this.apply(away ? botAction(game) : defaultAction(game), now, () => [])];
  }

  /** Counts who is ready: the match starts once everyone still here is, or `REMATCH_MS` after the first one was. */
  private rematch(now: number): Out[] {
    const d = this.data;
    const here = d.seats.filter((s) => s.cid && s.connected);
    if (!here.some((s) => s.again)) {
      d.wakeAt = null;
      return [this.roomOut()];
    }
    if (here.every((s) => s.again)) return this.startAgain(now);
    d.wakeAt ??= now + REMATCH_MS;
    return [this.roomOut()];
  }

  /** The next match in the same seats. Whoever hasn't answered starts on auto play and can step in at any time. */
  private startAgain(now: number): Out[] {
    const silent = this.data.seats.filter((s) => s.cid && s.connected && !s.again).map((s) => s.id);
    this.clearSeats();
    return this.start(now, silent);
  }

  /** Gives up the seats of people who are gone and forgets everything about the last match. */
  private clearSeats(): void {
    const d = this.data;
    for (const s of d.seats) {
      s.auto = s.again = false;
      s.missed = 0;
      if (!s.connected) {
        s.cid = null;
        s.name = TOKEN_NAME[s.token];
      }
    }
    for (const cid of Object.keys(d.belongings ?? {})) if (!this.seatOf(cid)) delete d.belongings![cid];
    if (!this.seatOf(d.hostCid ?? '')?.connected) d.hostCid = d.seats.find((s) => s.cid)?.cid ?? null;
  }

  /** Auto play on or off. Taking the seat back mid-decision starts that decision's clock afresh. */
  private setAuto(seat: SeatData, on: boolean, now: number): Out[] {
    const d = this.data;
    seat.missed = 0;
    if (!!seat.auto === on) return [];
    seat.auto = on;
    if (d.game?.pending?.playerId !== seat.id) return [this.roomOut()];
    this.schedule(d.busyUntil, now);
    return [this.roomOut(), { to: '*', msg: this.stateMsg(now, true) }];
  }

  private start(now: number, onAuto: PlayerId[] = []): Out[] {
    const d = this.data;
    this.dealTokens();
    const seats = d.seats.slice(0, d.seatCount);
    d.bots = seats.filter((s) => !s.cid).map((s) => s.id);
    for (const s of seats) {
      s.auto = onAuto.includes(s.id);
      s.missed = 0;
    }
    for (const s of seats) if (!s.cid) s.name = `${TOKEN_NAME[s.token]} Bot`;
    const seed = Math.floor(Math.random() * 2 ** 31);
    d.game = createGame({ seed, players: seats.map((s) => ({ id: s.id, name: s.name, token: s.token, ...(!d.classic && { gear: this.gearOf(s) }) })), config: { teams: !!d.teams, skills: !d.classic } });
    d.paid = false;
    d.phase = 'playing';
    d.version++;
    d.busyUntil = now + OPENING_MS;
    this.schedule(d.busyUntil, now);
    return [this.roomOut(), { to: '*', msg: this.stateMsg(now, true) }];
  }

  private apply(action: Action, now: number, fail: (message: string) => Out[]): Out[] {
    const d = this.data;
    const before = d.game!;
    let next: GameState;
    try {
      next = step(before, action);
    } catch (err) {
      if (err instanceof RuleError) return fail("That move isn't allowed right now");
      throw err;
    }
    d.game = next;
    d.version++;
    d.busyUntil = now + animationMs(before, next);
    if (next.winner) {
      d.phase = 'over';
      d.deadline = d.wakeAt = null;
      return [{ to: '*', msg: this.stateMsg(now, false) }, this.roomOut()];
    }
    this.schedule(d.busyUntil, now);
    return [{ to: '*', msg: this.stateMsg(now, false) }];
  }

  private seatById(id: PlayerId): SeatData {
    return this.data.seats.find((s) => s.id === id)!;
  }

  /** Sets the timer for a new decision: bots, players on auto and long-gone players move quickly, others get the full time. */
  private schedule(from: number, now: number): void {
    const d = this.data;
    const pending = d.game?.pending;
    if (!pending || !d.seats.some((s) => s.connected)) {
      d.deadline = d.wakeAt = null;
      return;
    }
    const start = Math.max(from, now);
    const seat = this.seatById(pending.playerId);
    if (d.bots.includes(seat.id) || seat.auto || (!seat.connected && now - (seat.goneAt ?? now) >= GRACE_MS)) {
      d.deadline = null;
      d.wakeAt = start + BOT_THINK_MS;
      return;
    }
    d.deadline = start + TURN_MS[pending.type];
    d.wakeAt = seat.connected ? d.deadline : Math.max(start + BOT_THINK_MS, Math.min(d.deadline, seat.goneAt! + GRACE_MS));
  }

  private roomOut(): Out {
    if (this.data.phase === 'lobby') this.dealTokens();
    return { to: '*', msg: { t: 'room', room: this.view() } };
  }

  private stateMsg(now: number, sync: boolean): ServerMessage {
    const d = this.data;
    return { t: 'state', state: redact(d.game!), version: d.version, msLeft: d.deadline === null ? null : Math.max(0, d.deadline - now), sync };
  }
}
