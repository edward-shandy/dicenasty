import { describe, expect, it } from 'vitest';
import { GROUPS, createGame, rentFor } from '@dicenasty/engine';
import type { GameState } from '@dicenasty/engine';
import { landingOn, rentTimes, setBroken, setCompleted, setTiles, setsOwned } from '../src/view/moments';

const game = (): GameState =>
  createGame({ seed: 1, players: [{ id: 'a', name: 'Ann', token: 'corgi' }, { id: 'b', name: 'Ben', token: 'cat' }] });

const own = (s: GameState, owner: string, tiles: readonly number[]): GameState => {
  const next = structuredClone(s);
  for (const t of tiles) next.properties[t] = { owner, level: 0, festival: 0 };
  return next;
};

describe('colour sets', () => {
  const two = own(game(), 'a', GROUPS[2].slice(1));
  const full = own(two, 'a', GROUPS[2]);

  it('are noticed only on the purchase that completes them', () => {
    expect(setCompleted(game(), two, GROUPS[2][1])).toBeNull();
    expect(setCompleted(two, full, GROUPS[2][0])).toEqual({ group: 2, tiles: GROUPS[2] });
    // Building on a set that was already full is no news.
    expect(setCompleted(full, full, GROUPS[2][0])).toBeNull();
  });

  it('double the rent and mark every tile', () => {
    expect(rentTimes(two, GROUPS[2][1])).toBe(1);
    expect(rentTimes(full, GROUPS[2][1])).toBe(2);
    expect(rentFor(full, GROUPS[2][1])).toBe(rentFor(two, GROUPS[2][1]) * 2);
    expect([...setTiles(full).keys()].sort((x, y) => x - y)).toEqual([...GROUPS[2]]);
    expect(setsOwned(full, 'a')).toBe(1);
  });

  it('break when a rival takes one tile', () => {
    const taken = own(full, 'b', [GROUPS[2][0]]);
    expect(setBroken(full, taken, GROUPS[2][0])).toBe('a');
    expect(setBroken(two, own(two, 'b', [GROUPS[2][1]]), GROUPS[2][1])).toBeNull();
    expect(setTiles(taken).size).toBe(0);
  });
});

describe('landing marker', () => {
  it('says what waits on the tile', () => {
    const s = own(game(), 'b', [1]);
    expect(landingOn(s, 'a', 2)).toMatchObject({ tone: 'free' });
    expect(landingOn(s, 'b', 1)).toMatchObject({ tone: 'mine' });
    expect(landingOn(s, 'a', 1).text).toBe(`Rent $${rentFor(s, 1)}`);
    expect(landingOn(s, 'a', 0)).toEqual({ text: '', tone: 'special' });
  });
});
