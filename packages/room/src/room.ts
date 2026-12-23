import { RuleError, botAction, createGame, defaultAction, isCountry, ownsGroup, step, tileAt } from '@dicenasty/engine';
import type { Action, GameEvent, GameState, PendingDecision, PlayerId, TokenId } from '@dicenasty/engine';
import { NAME_MAX, SEAT_IDS, SEAT_TOKENS, TOKEN_NAME } from './protocol.js';
import type { ClientMessage, RoomView, ServerMessage } from './protocol.js';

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
      return 1_600;
    case 'BANKRUPT':
      return 900;
    case 'WORLD_EVENT':
      return 2_200;
    case 'RENT_PAID':
      return 900;
    case 'TAKEOVER':
    case 'TAKEOVER_BLOCKED':
    case 'DEAL':
    case 'DEMOLISHED':
    case 'RENT_WAIVED':
    case 'FREE_STAY':
      return 700;
    case 'LIFELINE':
      return 1_100;
    // The corner's banner crosses the screen.
    case 'FESTIVAL':
    case 'STRANDED':
    case 'JET_READY':
      return 1_700;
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

function purchaseMs(e: GameEvent, before: GameState, after: GameState): number {
  if (e.type !== 'BOUGHT' && e.type !== 'TAKEOVER' && e.type !== 'DEAL') return 0;
  const tile = tileAt(e.tile);
  if (tile.kind === 'wonder') return WONDER_MS;
  const owner = after.properties[e.tile]?.owner;
  if (!isCountry(tile) || !owner) return 0;
  return ownsGroup(after, owner, tile.group) && !ownsGroup(before, owner, tile.group) ? SET_MS : 0;
}

export const animationMs = (before: GameState, after: GameState): number =>
  300 + after.events.reduce((sum, e) => sum + eventMs(e) + purchaseMs(e, before, after), 0);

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
}

/** Everything a room needs to survive a restart; kept in Durable Object storage as is. */
export interface RoomData {
  code: string;
  phase: 'lobby' | 'playing' | 'over';
  hostCid: string | null;
  seatCount: number;
  /** 2v2. Missing in rooms saved before this existed. */
  teams?: boolean;
  seats: SeatData[];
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

const cleanName = (raw: unknown, fallback: string): string =>
  (typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) : '') || fallback;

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
      seats: d.seats.map((s) => ({
        id: s.id,
        token: s.token,
        name: s.name,
        kind: d.phase !== 'lobby' && d.bots.includes(s.id) ? 'bot' : s.cid ? 'human' : 'open',
        connected: s.connected,
        auto: !!s.auto,
      })),
    };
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
        seat.name = cleanName(name, TOKEN_NAME[seat.token]);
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
    if (d.phase === 'lobby') {
      seat.cid = null;
      seat.name = TOKEN_NAME[seat.token];
    }
    if (d.hostCid === cid) d.hostCid = d.seats.find((s) => s.cid && s.connected)?.cid ?? (d.phase === 'lobby' ? null : cid);
    if (d.phase === 'playing' && d.game?.pending?.playerId === seat.id && d.deadline !== null) d.wakeAt = Math.min(d.deadline, now + GRACE_MS);
    if (!d.seats.some((s) => s.connected)) d.wakeAt = null;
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
        seat.name = cleanName(msg.name, TOKEN_NAME[seat.token]);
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
      case 'sit': {
        const to = d.seats.find((s) => s.id === msg.seat);
        if (!seat || !to || to === seat || d.phase !== 'lobby') return [];
        if (to.cid && !isHost) return fail('That seat is taken');
        const { cid: theirCid, name: theirName, connected, goneAt } = to;
        // A name typed by a person moves with them; an open seat keeps the explorer's own.
        const keep = (name: string, from: SeatData, at: SeatData) => (name === TOKEN_NAME[from.token] ? TOKEN_NAME[at.token] : name);
        Object.assign(to, { cid: seat.cid, name: keep(seat.name, seat, to), connected: seat.connected, goneAt: seat.goneAt });
        Object.assign(seat, { cid: theirCid, name: theirCid ? keep(theirName, to, seat) : TOKEN_NAME[seat.token], connected, goneAt });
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
        d.phase = 'lobby';
        d.game = null;
        d.bots = [];
        d.deadline = d.wakeAt = null;
        for (const s of d.seats) {
          s.auto = false;
          s.missed = 0;
          if (!s.connected) {
            s.cid = null;
            s.name = TOKEN_NAME[s.token];
          }
        }
        if (!this.seatOf(d.hostCid ?? '')?.connected) d.hostCid = cid;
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

  private start(now: number): Out[] {
    const d = this.data;
    const seats = d.seats.slice(0, d.seatCount);
    d.bots = seats.filter((s) => !s.cid).map((s) => s.id);
    for (const s of seats) {
      s.auto = false;
      s.missed = 0;
    }
    for (const s of seats) if (!s.cid) s.name = `${TOKEN_NAME[s.token]} Bot`;
    const seed = Math.floor(Math.random() * 2 ** 31);
    d.game = createGame({ seed, players: seats.map(({ id, name, token }) => ({ id, name, token })), config: { teams: !!d.teams } });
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
    return { to: '*', msg: { t: 'room', room: this.view() } };
  }

  private stateMsg(now: number, sync: boolean): ServerMessage {
    const d = this.data;
    return { t: 'state', state: redact(d.game!), version: d.version, msLeft: d.deadline === null ? null : Math.max(0, d.deadline - now), sync };
  }
}
