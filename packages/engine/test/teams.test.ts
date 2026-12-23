import { describe, expect, it } from 'vitest';
import {
  ECONOMY,
  GROUPS,
  RuleError,
  SIDES,
  WONDER_TILES,
  allied,
  botAction,
  createGame,
  netWorth,
  ownershipWin,
  partnerOf,
  rentFor,
  sideOf,
  sideWorth,
  simulateGame,
  strategicValue,
  wondersOwned,
} from '../src/index.js';
import type { GameConfig, GameState } from '../src/index.js';
import { act, eventTypes, game, own, placeAt, player, roll } from './helpers.js';

const duo = (config?: Partial<GameConfig>): GameState => game(4, { teams: true, ...config });

describe('2v2 teams', () => {
  it('pairs seats 1 and 3 against 2 and 4, so the teams take turns', () => {
    const s = duo();
    expect(s.players.map((p) => p.team)).toEqual([0, 1, 0, 1]);
    expect(partnerOf(s, 'p1')!.id).toBe('p3');
    expect(partnerOf(s, 'p4')!.id).toBe('p2');
    expect(sideOf(s, 'p2').map((p) => p.id)).toEqual(['p2', 'p4']);
    expect(allied(s, 'p1', 'p2')).toBe(false);
  });

  it('needs four players and stays out of normal games', () => {
    expect(() => createGame({ seed: 1, players: [{ id: 'a', name: 'A', token: 'corgi' }, { id: 'b', name: 'B', token: 'cat' }], config: { teams: true } })).toThrow(RuleError);
    const s = game(4);
    expect(partnerOf(s, 'p1')).toBeNull();
    expect(s.players[0]).not.toHaveProperty('team');
  });

  it('charges no rent at the partner’s place and lets you build there', () => {
    const [a] = GROUPS[1];
    const s = placeAt(own(duo(), 'p3', [a]), 'p1', a - 3);
    player(s, 'p1').laps = 2;
    const cash = player(s, 'p1').cash;
    const landed = roll(s, 1, 2);
    expect(eventTypes(landed)).toContain('FREE_STAY');
    expect(eventTypes(landed)).not.toContain('RENT_PAID');
    expect(player(landed, 'p1').cash).toBe(cash);
    expect(landed.pending).toMatchObject({ type: 'UPGRADE', playerId: 'p1', tile: a });
    const built = act(landed, { type: 'BUILD', level: 1 });
    expect(built.properties[a]).toMatchObject({ owner: 'p3', level: 1 });
    expect(player(built, 'p1').cash).toBeLessThan(cash);
  });

  it('never offers a takeover of the partner’s country, but does of a rival’s', () => {
    const [a] = GROUPS[1];
    const rival = roll(placeAt(own(duo(), 'p2', [a]), 'p1', a - 3), 1, 2);
    expect(rival.pending?.type).toBe('TAKEOVER');
    const friend = roll(placeAt(own(duo(), 'p3', [a]), 'p1', a - 3), 1, 2);
    expect(friend.pending?.type).not.toBe('TAKEOVER');
  });

  it('counts colour sets and Wonders for the team', () => {
    const [a, ...rest] = GROUPS[2];
    const s = own(own(duo(), 'p1', [a]), 'p3', rest);
    const alone = own(own(game(4), 'p1', [a]), 'p3', rest);
    expect(rentFor(s, a)).toBe(rentFor(alone, a) * ECONOMY.groupRentMultiplier);
    own(s, 'p2', WONDER_TILES.slice(0, 1));
    own(s, 'p4', WONDER_TILES.slice(1, 3));
    expect(wondersOwned(s, 'p2')).toBe(3);
    expect(rentFor(s, WONDER_TILES[0])).toBe(ECONOMY.wonderRent[3]);
  });

  it('wins together on ownership', () => {
    const s = own(own(duo(), 'p1', [...GROUPS[1], ...GROUPS[2]]), 'p3', [...GROUPS[3]]);
    expect(ownershipWin(s, 'p1')).toBe('TRIPLE_CROWN');
    expect(ownershipWin(s, 'p2')).toBeNull();
    const side = SIDES[1];
    const last = side[side.length - 1];
    const t = placeAt(own(own(duo(), 'p1', side.slice(0, 2)), 'p3', side.slice(2, -1)), 'p1', last - 3);
    const won = act(roll(t, 1, 2), { type: 'BUY', level: 0 });
    expect(won.winner).toEqual({ playerId: 'p1', reason: 'SIDE_SWEEP', team: 0 });
  });

  it('throws one lifeline a match before anything is sold', () => {
    const rich = GROUPS[8][0];
    const s = placeAt(own(own(duo(), 'p2', [rich], 3), 'p1', [1]), 'p1', rich - 3);
    player(s, 'p1').cash = 100;
    player(s, 'p3').cash = 60_000;
    const rent = rentFor(s, rich);
    const helped = roll(s, 1, 2);
    expect(eventTypes(helped)).toContain('LIFELINE');
    expect(eventTypes(helped)).not.toContain('SOLD');
    expect(player(helped, 'p1')).toMatchObject({ cash: 0, bankrupt: false, lifelineUsed: true });
    expect(player(helped, 'p3').cash).toBe(60_000 - (rent - 100));

    player(s, 'p1').lifelineUsed = true;
    const alone = roll(s, 1, 2);
    expect(eventTypes(alone)).not.toContain('LIFELINE');
    expect(player(alone, 'p1').bankrupt).toBe(true);
    expect(alone.winner).toBeNull();
  });

  it('ends when both rivals are bankrupt', () => {
    const rich = GROUPS[8][0];
    const s = placeAt(own(duo(), 'p2', [rich], 3), 'p1', rich - 3);
    Object.assign(player(s, 'p3'), { bankrupt: true, cash: 0 });
    player(s, 'p1').cash = 100;
    const end = roll(s, 1, 2);
    expect(end.winner).toMatchObject({ reason: 'LAST_STANDING', team: 1 });
  });

  it('goes to the team worth more together after the last round', () => {
    const s = duo({ maxRounds: 1 });
    s.current = 3;
    s.pending = { type: 'ROLL', playerId: 'p4' };
    placeAt(s, 'p4', 1);
    player(s, 'p2').cash = 50_000; // the richest single player
    player(s, 'p4').cash = 1_000;
    player(s, 'p1').cash = 30_000;
    player(s, 'p3').cash = 40_000;
    let end = roll(s, 1, 2);
    while (!end.winner) end = act(end, end.pending!.type === 'ROLL' ? { type: 'ROLL' } : { type: 'PASS' });
    expect(end.winner).toMatchObject({ playerId: 'p3', reason: 'RICHEST', team: 0 });
    expect(sideWorth(end, 'p1')).toBe(netWorth(end, player(end, 'p1')) + netWorth(end, player(end, 'p3')));
  });

  it('collects birthday money, deals and typhoons only from rivals', () => {
    const s = duo();
    s.fortune = { deck: ['BIRTHDAY'], next: 0 };
    const party = roll(s, 1, 2); // from START to the Fortune tile
    expect(party.events.filter((e) => e.type === 'GIFT').map((e) => (e as { fromId: string }).fromId)).toEqual(['p2', 'p4']);
    const t = own(own(duo(), 'p3', [1], 2), 'p2', [2], 2);
    t.fortune = { deck: ['TYPHOON'], next: 0 };
    expect(roll(t, 1, 2).pending).toMatchObject({ type: 'TYPHOON', tiles: [2] });
  });

  it('gives bots a feel for the partner', () => {
    const [a, b] = GROUPS[1];
    const withPartner = strategicValue(own(duo(), 'p3', [a]), 'p1', b);
    const withRival = strategicValue(own(duo(), 'p2', [a]), 'p1', b);
    expect(withPartner).toBeGreaterThan(withRival);
  });

  it('plays whole games between bots', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const end = simulateGame(seed, 4, { policy: (s) => botAction(s, seed % 2 ? 'normal' : 'hard'), onStep: (s) => s.players.forEach((p) => expect(p.cash).toBeGreaterThanOrEqual(0)) }, { teams: true });
      expect(end.winner!.team).toBe(player(end, end.winner!.playerId).team);
      expect(player(end, end.winner!.playerId).bankrupt).toBe(false);
    }
  });
});
