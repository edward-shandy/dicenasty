import { describe, expect, it } from 'vitest';
import { GROUPS, createGame } from '@dicenasty/engine';
import { BOT_THINK_MS, EMOTE_GAP_MS, GRACE_MS, MISSES_TO_AUTO, OPENING_MS, RoomCore, TURN_MS, animationMs } from '../src/room';
import { MAX_SIGNAL, REMATCH_MS } from '../src';
import type { Out, ServerMessage } from '../src';

const A = 'client-aaaa';
const B = 'client-bbbb';
const C = 'client-cccc';

const msgs = (outs: Out[], type: ServerMessage['t']) => outs.filter((o) => o.msg.t === type);
const stateOf = (outs: Out[]) => {
  const m = outs.find((o) => o.msg.t === 'state')?.msg;
  return m && m.t === 'state' ? m : null;
};

/** A started two-human room: A is host on p1, B on p2, plus one bot seat. */
function started(now = 1_000) {
  const room = RoomCore.create('ABCD');
  room.join(A, 'Ana', now);
  room.join(B, 'Budi', now);
  room.message(A, { t: 'seats', count: 3 }, now);
  room.message(A, { t: 'start' }, now);
  return room;
}

/** The same room once its match is over. */
function finished() {
  const room = started();
  let now = 1_000;
  for (let i = 0; i < 5_000 && room.data.phase === 'playing'; i++) {
    now = room.data.wakeAt!;
    room.tick(now);
  }
  expect(room.data.phase).toBe('over');
  return { room, now };
}

describe('lobby', () => {
  it('seats joiners in order and makes the first one host', () => {
    const room = RoomCore.create('ABCD');
    const outs = room.join(A, '  Ana  ', 0);
    expect(outs[0]).toEqual({ to: A, msg: { t: 'welcome', you: 'p1' } });
    room.join(B, 'Budi the Very Long Name', 0);
    const view = room.view();
    expect(view.host).toBe('p1');
    expect(view.seats.map((s) => [s.name, s.kind])).toEqual([
      ['Ana', 'human'],
      ['Budi the Ver', 'human'],
      ['Penguin', 'open'],
      ['Turtle', 'open'],
    ]);
    expect(view.seatCount).toBe(2);
  });

  it('frees a seat when its tab leaves the lobby and hands host to the next player', () => {
    const room = RoomCore.create('ABCD');
    room.join(A, 'Ana', 0);
    room.join(B, 'Budi', 0);
    room.leave(A, 0);
    const view = room.view();
    expect(view.seats[0].kind).toBe('open');
    expect(view.host).toBe('p2');
  });

  it('only lets the host change seats or start, and never below the taken seats', () => {
    const room = RoomCore.create('ABCD');
    room.join(A, 'Ana', 0);
    room.join(B, 'Budi', 0);
    expect(msgs(room.message(B, { t: 'start' }, 0), 'error')).toHaveLength(1);
    expect(msgs(room.message(A, { t: 'seats', count: 1 }, 0), 'error')).toHaveLength(1);
    room.message(A, { t: 'seats', count: 4 }, 0);
    expect(room.view().seatCount).toBe(4);
  });

  it('lets the host turn on 2v2, which always plays with four', () => {
    const room = RoomCore.create('ABCD');
    room.join(A, 'Ana', 0);
    room.join(B, 'Budi', 0);
    expect(msgs(room.message(B, { t: 'teams', on: true }, 0), 'error')).toHaveLength(1);
    room.message(A, { t: 'teams', on: true }, 0);
    expect(room.view()).toMatchObject({ teams: true, seatCount: 4 });
    expect(msgs(room.message(A, { t: 'seats', count: 3 }, 0), 'error')).toHaveLength(1);
    room.message(A, { t: 'start' }, 0);
    expect(room.data.game!.players.map((p) => p.team)).toEqual([0, 1, 0, 1]);
  });

  it('moves a player to an open seat, so friends can team up', () => {
    const room = RoomCore.create('ABCD');
    room.join(A, 'Ana', 0);
    room.join(B, '', 0);
    const outs = room.message(B, { t: 'sit', seat: 'p3' }, 0);
    expect(outs[0]).toEqual({ to: B, msg: { t: 'welcome', you: 'p3' } });
    expect(room.view().seats.map((s) => [s.name, s.kind])).toEqual([
      ['Ana', 'human'],
      ['Cat', 'open'],
      ['Penguin', 'human'],
      ['Turtle', 'open'],
    ]);
    expect(room.view().seatCount).toBe(3);
    expect(msgs(room.message(B, { t: 'sit', seat: 'p1' }, 0), 'error')).toHaveLength(1);
  });

  it('lets the host trade places with someone and stay host', () => {
    const room = RoomCore.create('ABCD');
    room.join(A, 'Ana', 0);
    room.join(B, 'Budi', 0);
    const outs = room.message(A, { t: 'sit', seat: 'p2' }, 0);
    expect(msgs(outs, 'welcome').map((o) => [o.to, (o.msg as { you: string }).you])).toEqual([[A, 'p2'], [B, 'p1']]);
    expect(room.view().host).toBe('p2');
    expect(room.view().seats.slice(0, 2).map((s) => s.name)).toEqual(['Budi', 'Ana']);
  });

  it('turns late joiners into spectators once the game runs', () => {
    const room = started();
    const outs = room.join(C, 'Citra', 2_000);
    expect(outs[0].msg).toEqual({ t: 'welcome', you: null });
    expect(stateOf(outs)?.sync).toBe(true);
  });
});

describe('game', () => {
  it('fills open seats with bots and hides the RNG and deck order', () => {
    const room = started();
    const view = room.view();
    expect(view.phase).toBe('playing');
    expect(view.seats.slice(0, 3).map((s) => s.kind)).toEqual(['human', 'human', 'bot']);
    expect(room.data.game!.players.map((p) => p.name)).toEqual(['Ana', 'Budi', 'Penguin Bot']);
    const outs = room.join(A, 'Ana', 1_100);
    expect(stateOf(outs)!.state.rng).toBe(0);
    expect(stateOf(outs)!.state.fortune.deck).toEqual([]);
    expect(stateOf(outs)!.state.world.deck).toEqual([]);
  });

  it('accepts a move only from the seat whose turn it is', () => {
    const room = started();
    expect(room.data.game!.pending).toMatchObject({ type: 'ROLL', playerId: 'p1' });
    expect(msgs(room.message(B, { t: 'action', action: { type: 'ROLL', playerId: 'p1' } }, 2_000), 'error')).toHaveLength(1);
    expect(msgs(room.message(A, { t: 'action', action: { type: 'ROLL', playerId: 'p2' } }, 2_000), 'error')).toHaveLength(1);
    const outs = room.message(A, { t: 'action', action: { type: 'ROLL', playerId: 'p1' } }, 2_000);
    const state = stateOf(outs)!;
    expect(state.sync).toBe(false);
    expect(state.version).toBe(2);
    expect(outs.every((o) => o.to === '*')).toBe(true);
  });

  it('leaves time for the opening shot before the first turn starts counting', () => {
    const room = started();
    const from = room.data.busyUntil - OPENING_MS;
    expect(room.data.deadline).toBe(from + OPENING_MS + TURN_MS.ROLL);
    expect(room.tick(from + OPENING_MS)).toEqual([]);
  });

  it('plays the default move when a connected player runs out of time', () => {
    const room = started();
    const deadline = room.data.deadline!;
    expect(deadline).toBe(room.data.busyUntil + TURN_MS.ROLL);
    expect(room.tick(deadline - 1)).toEqual([]);
    const outs = room.tick(deadline);
    expect(stateOf(outs)!.state.events.some((e) => e.type === 'ROLLED' && e.playerId === 'p1')).toBe(true);
  });

  it('holds a dropped player\'s turn for the grace period, then lets the autopilot play it', () => {
    const room = started();
    const deadline = room.data.deadline!;
    room.leave(A, 1_200);
    expect(room.data.deadline).toBe(deadline);
    expect(room.data.wakeAt).toBe(1_200 + GRACE_MS);
    const outs = room.tick(1_200 + GRACE_MS);
    expect(stateOf(outs)!.state.events.some((e) => e.type === 'ROLLED' && e.playerId === 'p1')).toBe(true);
  });

  it('gives the seat and the time left back to a player who returns in time', () => {
    const room = started();
    const deadline = room.data.deadline!;
    room.leave(A, 1_200);
    const outs = room.join(A, 'someone else', 3_000);
    expect(outs[0].msg).toEqual({ t: 'welcome', you: 'p1' });
    const state = stateOf(outs)!;
    expect(state.sync).toBe(true);
    expect(state.msLeft).toBe(deadline - 3_000);
    expect(room.data.wakeAt).toBe(deadline);
    expect(room.view().seats[0].name).toBe('Ana');
  });

  it('plays a long-gone player\'s later turns quickly', () => {
    const room = started();
    room.leave(B, 1_000);
    // Ana idles until her turns pass to Budi, long after his grace period ran out.
    for (let i = 0; i < 50 && room.data.game!.pending!.playerId !== 'p2'; i++) room.tick(room.data.wakeAt!);
    expect(room.data.game!.pending!.playerId).toBe('p2');
    expect(room.data.busyUntil - 1_000).toBeGreaterThan(GRACE_MS);
    expect(room.data.deadline).toBeNull();
    expect(room.data.wakeAt).toBe(room.data.busyUntil + BOT_THINK_MS);
  });

  it('pauses while nobody is connected', () => {
    const room = started();
    room.leave(A, 1_200);
    room.leave(B, 1_200);
    expect(room.data.wakeAt).toBeNull();
    room.join(B, 'Budi', 5_000);
    expect(room.data.wakeAt).not.toBeNull();
  });

  it('runs a whole game on timers alone, then goes back to the lobby when the host says so', () => {
    const { room, now } = finished();
    expect(room.data.game!.winner).toBeTruthy();
    room.leave(B, now);
    room.message(A, { t: 'lobby' }, now);
    const view = room.view();
    expect(view.phase).toBe('lobby');
    expect(view.seats.map((s) => s.kind)).toEqual(['human', 'open', 'open', 'open']);
  });
});

describe('animation time', () => {
  it('waits longer when a purchase completes a colour set, so the next clock starts after the celebration', () => {
    const game = createGame({ seed: 1, players: [{ id: 'p1', name: 'Ana', token: 'corgi' }, { id: 'p2', name: 'Budi', token: 'cat' }] });
    const [first, last] = [GROUPS[1][0], GROUPS[1].at(-1)!];
    const land = { owner: 'p1', level: 0, festival: 0 } as const;
    const buy = (before: typeof game): number =>
      animationMs(before, { ...before, properties: { ...before.properties, [last]: land }, events: [{ type: 'BOUGHT', playerId: 'p1', tile: last, level: 0, cost: 1_000 }] });
    expect(GROUPS[1]).toHaveLength(2);
    expect(buy({ ...game, properties: { [first]: land } }) - buy(game)).toBeGreaterThan(3_000);
  });
});

describe('auto play', () => {
  /** p1 rolls but lets every other decision expire, until `n` have; Budi's turns go to the server so they never block. */
  function idle(n: number) {
    const room = started();
    room.message(B, { t: 'auto', on: true }, 1_000);
    let outs: Out[] = [];
    const me = room.data.seats[0];
    for (let i = 0; i < 400 && (me.missed ?? 0) < n && !me.auto; i++) {
      const pending = room.data.game!.pending!;
      const missed = me.missed;
      if (pending.playerId === 'p1' && (pending.type === 'ROLL' || pending.type === 'STRANDED')) {
        room.message(A, { t: 'action', action: { type: 'ROLL', playerId: 'p1' } }, room.data.busyUntil);
        // Rolling is a move, which wipes the count; put it back so two popups in different turns add up here.
        me.missed = missed;
      } else outs = room.tick(room.data.wakeAt!);
    }
    return { room, outs };
  }

  it('takes over at once when nobody rolls, and rolls', () => {
    const room = started();
    expect(room.tick(room.data.deadline! - 1)).toEqual([]);
    const outs = room.tick(room.data.deadline!);
    expect(room.view().seats[0].auto).toBe(true);
    expect(msgs(outs, 'room')).toHaveLength(1);
    expect(stateOf(outs)!.state.events[0]).toMatchObject({ type: 'ROLLED', playerId: 'p1' });
  });

  it('takes over after two other missed decisions in a row and tells everyone', () => {
    expect(idle(1).room.view().seats[0].auto).toBe(false);
    const { room, outs } = idle(MISSES_TO_AUTO);
    expect(room.view().seats[0].auto).toBe(true);
    expect(msgs(outs, 'room')).toHaveLength(1);
    for (let i = 0; i < 400 && room.data.game!.pending!.playerId !== 'p1'; i++) room.tick(room.data.wakeAt!);
    expect(room.data.deadline).toBeNull();
    expect(room.data.wakeAt).toBe(room.data.busyUntil + BOT_THINK_MS);
  });

  it('forgets a missed decision once the player moves again', () => {
    const { room } = idle(1);
    for (let i = 0; i < 400 && room.data.game!.pending!.playerId !== 'p1'; i++) room.tick(room.data.wakeAt!);
    const type = room.data.game!.pending!.type;
    const action = type === 'ROLL' || type === 'STRANDED' || type === 'JET' ? 'ROLL' : 'PASS';
    expect(msgs(room.message(A, { t: 'action', action: { type: action, playerId: 'p1' } }, room.data.busyUntil), 'error')).toHaveLength(0);
    expect(room.data.seats[0].missed).toBe(0);
  });

  it('gives a fresh clock to a player who takes the seat back', () => {
    const room = started();
    room.message(A, { t: 'auto', on: true }, 8_000);
    expect(room.data.wakeAt).toBe(8_000 + BOT_THINK_MS);
    const outs = room.message(A, { t: 'auto', on: false }, 8_100);
    expect(room.view().seats[0].auto).toBe(false);
    expect(stateOf(outs)).toMatchObject({ sync: true, msLeft: TURN_MS.ROLL });
    expect(room.tick(8_000 + BOT_THINK_MS)).toEqual([]);
  });

  it('starts the next match with nobody on auto, and ignores watchers', () => {
    const room = started();
    room.join(C, 'Citra', 1_500);
    expect(room.message(C, { t: 'auto', on: true }, 1_500)).toEqual([]);
    room.message(A, { t: 'auto', on: true }, 1_500);
    room.data.phase = 'over';
    room.message(A, { t: 'lobby' }, 2_000);
    expect(room.view().seats.some((s) => s.auto)).toBe(false);
  });
});

describe('rematch', () => {
  it('starts in the same seats as soon as everyone is ready', () => {
    const { room, now } = finished();
    const { version, game } = room.data;
    expect(stateOf(room.message(A, { t: 'rematch' }, now))).toBeNull();
    expect(room.view().seats.map((s) => s.again)).toEqual([true, false, false, false]);
    const first = stateOf(room.message(B, { t: 'rematch' }, now + 500))!;
    expect(first.sync).toBe(true);
    expect(first.version).toBeGreaterThan(version);
    expect(first.state.round).toBe(1);
    expect(room.data.game!.seed).not.toBe(game!.seed);
    expect(room.view()).toMatchObject({ phase: 'playing', seatCount: 3 });
    expect(room.view().seats.slice(0, 3).map((s) => [s.name, s.kind, s.auto, s.again])).toEqual([
      ['Ana', 'human', false, false],
      ['Budi', 'human', false, false],
      ['Penguin Bot', 'bot', false, false],
    ]);
  });

  it('does not wait forever: the silent ones start on auto play', () => {
    const { room, now } = finished();
    room.message(B, { t: 'rematch' }, now);
    expect(room.data.wakeAt).toBe(now + REMATCH_MS);
    expect(room.tick(now + REMATCH_MS - 1)).toEqual([]);
    expect(stateOf(room.tick(now + REMATCH_MS))).not.toBeNull();
    expect(room.view().seats.slice(0, 2).map((s) => s.auto)).toEqual([true, false]);
  });

  it('can be taken back, and stops waiting for someone who leaves', () => {
    const { room, now } = finished();
    room.message(A, { t: 'rematch' }, now);
    room.message(A, { t: 'rematch', on: false }, now);
    expect(room.data.wakeAt).toBeNull();
    room.message(A, { t: 'rematch' }, now);
    expect(stateOf(room.leave(B, now))).not.toBeNull();
    expect(room.view().seats[1]).toMatchObject({ kind: 'bot', name: 'Cat Bot' });
  });

  it('leaves the way back to the lobby to the host', () => {
    const { room, now } = finished();
    expect(msgs(room.message(B, { t: 'lobby' }, now), 'error')).toHaveLength(1);
    room.message(A, { t: 'lobby' }, now);
    expect(room.data.phase).toBe('lobby');
  });
});

describe('emotes', () => {
  it('reach everyone, one at a time, and only from people at the table', () => {
    const room = started();
    expect(room.message(B, { t: 'emote', emote: 'laugh' }, 5_000)).toEqual([{ to: '*', msg: { t: 'emote', from: 'p2', emote: 'laugh' } }]);
    expect(room.message(B, { t: 'emote', emote: 'love' }, 5_000 + EMOTE_GAP_MS - 1)).toEqual([]);
    expect(room.message(A, { t: 'emote', emote: 'sad' }, 5_100)).toHaveLength(1);
    expect(room.message(B, { t: 'emote', emote: 'love' }, 5_000 + EMOTE_GAP_MS)).toHaveLength(1);
    room.join(C, 'Citra', 6_000);
    expect(room.message(C, { t: 'emote', emote: 'love' }, 9_000)).toEqual([]);
    expect(room.message(A, { t: 'emote', emote: '<b>' as never }, 9_000)).toEqual([]);
  });
});

describe('voice chat', () => {
  const voices = (room: RoomCore) => room.view().seats.map((s) => s.voice);
  /** Ana (1) and Budi (2) in the call, still in the lobby. */
  const call = () => {
    const room = RoomCore.create('ABCD');
    room.join(A, 'Ana', 0);
    room.join(B, 'Budi', 0);
    room.message(A, { t: 'voice', on: true }, 0);
    room.message(B, { t: 'voice', on: true }, 0);
    return room;
  };

  it('numbers everyone who joins, and forgets them when they leave the call or the room', () => {
    const room = call();
    expect(voices(room)).toEqual([1, 2, null, null]);
    room.message(A, { t: 'voice', on: false }, 0);
    expect(voices(room)).toEqual([null, 2, null, null]);
    room.message(A, { t: 'voice', on: true }, 0);
    room.leave(B, 0);
    expect(voices(room)).toEqual([3, null, null, null]);
  });

  it('passes signals on to the one person they are for', () => {
    const room = call();
    expect(room.message(A, { t: 'rtc', to: 2, data: { e: 1 } }, 0)).toEqual([{ to: B, msg: { t: 'rtc', from: 1, data: { e: 1 } } }]);
    expect(room.message(A, { t: 'rtc', to: 1, data: {} }, 0)).toEqual([]);
    expect(room.message(A, { t: 'rtc', to: 9, data: {} }, 0)).toEqual([]);
    expect(room.message(A, { t: 'rtc', to: null as never, data: {} }, 0)).toEqual([]);
    expect(room.message(A, { t: 'rtc', to: 2, data: 'x'.repeat(MAX_SIGNAL) }, 0)).toEqual([]);
  });

  it('is only for people in the call', () => {
    const room = call();
    room.message(A, { t: 'voice', on: false }, 0);
    expect(room.message(A, { t: 'rtc', to: 2, data: {} }, 0)).toEqual([]);
    expect(room.message(B, { t: 'rtc', to: 1, data: {} }, 0)).toEqual([]);
    expect(room.message(C, { t: 'voice', on: true }, 0)).toEqual([]);
  });

  it('shows whose microphone is off, also after a change of seats, and starts afresh with every call', () => {
    const room = call();
    const muted = () => room.view().seats.map((s) => s.muted);
    expect(muted()).toEqual([false, false, false, false]);
    expect(room.message(A, { t: 'mute', on: true }, 0)).toHaveLength(1);
    // Nothing new, so nobody needs to hear about it.
    expect(room.message(A, { t: 'mute', on: true }, 0)).toEqual([]);
    expect(muted()).toEqual([true, false, false, false]);
    room.message(A, { t: 'sit', seat: 'p2' }, 0);
    expect(muted()).toEqual([false, true, false, false]);
    room.message(A, { t: 'mute', on: false }, 0);
    expect(muted()).toEqual([false, false, false, false]);
    room.message(B, { t: 'voice', on: true, muted: true }, 0);
    expect(muted()).toEqual([true, false, false, false]);
    room.message(B, { t: 'voice', on: false }, 0);
    expect(room.message(B, { t: 'mute', on: true }, 0)).toEqual([]);
    expect(muted()).toEqual([false, false, false, false]);
  });

  it('moves along to another seat, telling people where they sit first', () => {
    const room = call();
    room.message(A, { t: 'teams', on: true }, 0);
    const outs = room.message(A, { t: 'sit', seat: 'p2' }, 0);
    expect(voices(room)).toEqual([2, 1, null, null]);
    expect(outs.findIndex((o) => o.msg.t === 'welcome')).toBeLessThan(outs.findIndex((o) => o.msg.t === 'room'));
    room.message(A, { t: 'sit', seat: 'p4' }, 0);
    expect(voices(room)).toEqual([2, null, null, 1]);
  });

  it('goes on through the match and into the next one', () => {
    const room = call();
    room.message(A, { t: 'start' }, 0);
    expect(voices(room).slice(0, 2)).toEqual([1, 2]);
    room.data.phase = 'over';
    room.message(A, { t: 'rematch' }, 1_000);
    room.message(B, { t: 'rematch' }, 1_000);
    expect(room.data.phase).toBe('playing');
    expect(voices(room).slice(0, 2)).toEqual([1, 2]);
    room.data.phase = 'over';
    room.message(A, { t: 'lobby' }, 2_000);
    expect(voices(room).slice(0, 2)).toEqual([1, 2]);
  });
});

describe('cards, dice and coins', () => {
  const gear = { corgi: { hero: 'hana', grade: 'mythic' }, cat: { grade: 'epic', die: 'star' }, penguin: {}, turtle: {} } as const;
  const play = (room: RoomCore) => {
    for (let i = 0; i < 5_000 && room.data.phase === 'playing'; i++) room.tick(room.data.wakeAt!);
    expect(room.data.phase).toBe('over');
  };
  const table = (classic = false) => {
    const room = RoomCore.create('ABCD');
    room.join(A, 'Ana', 0);
    room.join(B, 'Budi', 0);
    room.setBelongings(A, { gear, wallet: 'wallet-a' });
    room.setBelongings(B, { gear, wallet: 'wallet-b' });
    if (classic) room.message(A, { t: 'classic', on: true }, 0);
    return room;
  };

  it('seats people as the explorer they picked; the earlier seat gets one that two want', () => {
    const room = table();
    const tokens = () => room.view().seats.map((s) => s.token);
    expect(tokens()).toEqual(['corgi', 'cat', 'penguin', 'turtle']);
    room.setBelongings(B, { gear, wallet: 'wallet-b', token: 'penguin' });
    expect(tokens()).toEqual(['corgi', 'penguin', 'cat', 'turtle']);
    expect(room.view().seats[2].name).toBe('Cat');
    room.setBelongings(A, { gear, wallet: 'wallet-a', token: 'penguin' });
    expect(tokens()).toEqual(['penguin', 'cat', 'corgi', 'turtle']);
    room.message(A, { t: 'start' }, 0);
    expect(room.data.game!.players.map((p) => p.token)).toEqual(['penguin', 'cat']);
    // Another pick waits for the next match.
    room.setBelongings(A, { gear, wallet: 'wallet-a', token: 'turtle' });
    expect(tokens()[0]).toBe('penguin');
  });

  it('brings each player the gear for the seat they sit in, and keeps their wallet private', () => {
    const room = table();
    expect(room.view().seats.slice(0, 2).map((s) => s.gear)).toEqual([gear.corgi, gear.cat]);
    room.message(A, { t: 'sit', seat: 'p2' }, 0);
    expect(room.view().seats.slice(0, 2).map((s) => s.gear)).toEqual([gear.corgi, gear.cat]);
    const outs = [...room.join(A, 'Ana', 0), ...room.message(A, { t: 'start' }, 0)];
    expect(JSON.stringify(outs)).not.toContain('wallet');
    expect(stateOf(outs)!.state.players.map((p) => p.gear)).toEqual([gear.corgi, gear.cat]);
  });

  it('leaves everything at home in a Classic match, which only the host can choose', () => {
    const room = table(true);
    expect(room.view().classic).toBe(true);
    expect(msgs(room.message(B, { t: 'classic', on: false }, 0), 'error')).toHaveLength(1);
    const { state } = stateOf(room.message(A, { t: 'start' }, 0))!;
    expect(state.config.skills).toBe(false);
    expect(state.players.every((p) => !p.gear)).toBe(true);
  });

  it('pays everyone who stayed to the end, once', () => {
    const room = table();
    room.message(A, { t: 'start' }, 0);
    expect(room.takePayouts()).toEqual([]);
    play(room);
    const winner = room.data.game!.winner!.playerId;
    const due = room.takePayouts();
    expect(due.map((p) => [p.wallet, p.won, p.online])).toEqual([
      ['wallet-a', winner === 'p1', true],
      ['wallet-b', winner === 'p2', true],
    ]);
    expect(room.takePayouts()).toEqual([]);
    room.message(A, { t: 'rematch' }, 0);
    room.message(B, { t: 'rematch' }, 0);
    play(room);
    expect(room.takePayouts()).toHaveLength(2);
  });

  it('pays nothing to someone who left, and counts one profile in two tabs as one person', () => {
    const left = table();
    left.message(A, { t: 'start' }, 0);
    left.leave(B, 0);
    play(left);
    expect(left.takePayouts().map((p) => [p.wallet, p.online])).toEqual([['wallet-a', true]]);
    const twice = table();
    twice.setBelongings(B, { gear, wallet: 'wallet-a' });
    twice.message(A, { t: 'start' }, 0);
    play(twice);
    expect(twice.takePayouts()).toMatchObject([{ wallet: 'wallet-a', won: true, online: false }]);
  });

  it('pays a match against bots as one', () => {
    const room = RoomCore.create('ABCD');
    room.join(A, 'Ana', 0);
    room.setBelongings(A, { gear, wallet: 'wallet-a' });
    room.message(A, { t: 'start' }, 0);
    play(room);
    expect(room.takePayouts()).toMatchObject([{ online: false }]);
  });
});
