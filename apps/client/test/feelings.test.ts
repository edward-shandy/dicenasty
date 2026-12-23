import { describe, expect, it } from 'vitest';
import { GROUPS, SIDES, WONDER_TILES, createGame } from '@dicenasty/engine';
import type { GameState, TokenId } from '@dicenasty/engine';
import { EMOTES } from '@dicenasty/room';
import { destinations } from '../src/view/corners';
import { EMOTE_TEXT, faceUrl, feelings } from '../src/view/feelings';
import { hunters, spoiled, stake } from '../src/view/reach';

const game = (): GameState =>
  createGame({ seed: 1, players: [{ id: 'a', name: 'Ann', token: 'corgi' }, { id: 'b', name: 'Ben', token: 'cat' }, { id: 'c', name: 'Cy', token: 'turtle' }] });

const own = (s: GameState, owner: string, tiles: readonly number[], level: 0 | 4 = 0): GameState => {
  const next = structuredClone(s);
  for (const t of tiles) next.properties[t] = { owner, level, festival: 0 };
  return next;
};

describe('faces', () => {
  it('has a picture of every explorer in every mood, and words for every emote', () => {
    for (const token of ['corgi', 'cat', 'penguin', 'turtle'] as TokenId[]) for (const mood of ['calm', ...EMOTES] as const) expect(faceUrl(token, mood), `${token} ${mood}`).toBeTruthy();
    for (const e of EMOTES) expect(EMOTE_TEXT[e]).toBeTruthy();
  });

  it('turns a rent into one glad and one sorry face', () => {
    expect(feelings({ type: 'RENT_PAID', playerId: 'a', ownerId: 'b', tile: 1, amount: 500 })).toEqual([['a', 'sad'], ['b', 'happy']]);
    expect(feelings({ type: 'RENT_PAID', playerId: 'a', ownerId: 'b', tile: 1, amount: 20_000 })).toEqual([['a', 'shock'], ['b', 'laugh']]);
  });
});

describe('one tile from winning', () => {
  const [last, ...rest] = SIDES[2];
  const close = own(game(), 'b', rest);

  it('tells each player what the tile would decide', () => {
    expect(hunters(close)).toEqual([{ playerId: 'b', reaches: [{ tile: last, reason: 'SIDE_SWEEP' }] }]);
    expect(stake(close, 'b', last)).toMatchObject({ kind: 'win' });
    expect(stake(close, 'a', last)).toMatchObject({ kind: 'stop', text: 'Stops Ben\'s Side Sweep!' });
    expect(stake(own(game(), 'a', GROUPS[1].slice(1)), 'a', GROUPS[1][0])).toMatchObject({ kind: 'set' });
    expect(stake(game(), 'a', last)).toBeNull();
  });

  it('is off once a Landmark stands there, or a rival has the Wonder', () => {
    expect(spoiled(close, own(close, 'a', [last]))).toEqual([]);
    expect(spoiled(close, own(close, 'a', [last], 4)).map((r) => r.playerId)).toEqual(['b']);
    const three = own(game(), 'b', WONDER_TILES.slice(1));
    expect(spoiled(three, own(three, 'a', [WONDER_TILES[0]])).map((r) => r.playerId)).toEqual(['b']);
  });

  it('comes first among the places to fly to', () => {
    const tiles = [last, WONDER_TILES[0], 1, 2];
    expect(destinations(close, 'b', tiles)[0]).toMatchObject({ tile: last, why: 'Wins the match!' });
    expect(destinations(close, 'a', tiles)[0]).toMatchObject({ tile: last, why: 'Stops a rival!' });
  });
});
