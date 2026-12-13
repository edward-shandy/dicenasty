import { describe, expect, it } from 'vitest';
import {
  BOARD,
  ECONOMY,
  createGame,
  defaultAction,
  isCountry,
  isLegal,
  legalActions,
  nextRandom,
  playOut,
  simulateGame,
  DEFAULT_SEATS,
} from '../src/index.js';
import type { Action, GameState, Policy } from '../src/index.js';

/** Returns every broken rule in a state; must stay empty after every step of any game. */
function violations(s: GameState): string[] {
  const out: string[] = [];
  const alive = new Set(s.players.filter((p) => !p.bankrupt).map((p) => p.id));
  for (const p of s.players) {
    if (p.cash < 0 || !Number.isInteger(p.cash)) out.push(`${p.id} has invalid cash ${p.cash}`);
    if (p.position < 0 || p.position >= BOARD.length) out.push(`${p.id} is off the board at ${p.position}`);
    if (p.bankrupt && p.cash !== 0) out.push(`bankrupt ${p.id} still has cash`);
  }
  for (const [index, prop] of Object.entries(s.properties)) {
    const tile = BOARD[Number(index)];
    if (!alive.has(prop.owner)) out.push(`tile ${index} owned by out player ${prop.owner}`);
    if (tile.kind !== 'country' && tile.kind !== 'wonder') out.push(`non-property tile ${index} is owned`);
    if (prop.level > (isCountry(tile) ? ECONOMY.landmarkLevel : 0)) out.push(`tile ${index} has level ${prop.level}`);
    if (prop.festival > ECONOMY.festivalMaxStacks) out.push(`tile ${index} has festival ${prop.festival}`);
  }
  if (s.round > s.config.maxRounds) out.push(`round ${s.round} beyond limit`);
  if (s.winner) {
    if (s.pending !== null) out.push('pending decision after game over');
    if (!alive.has(s.winner.playerId)) out.push('winner is bankrupt');
  } else {
    const current = s.players[s.current];
    if (s.pending?.playerId !== current.id) out.push(`pending is for ${s.pending?.playerId}, current is ${current.id}`);
    if (!alive.has(current.id)) out.push(`current player ${current.id} is bankrupt`);
    if (legalActions(s).length === 0) out.push('no legal action');
    if (!isLegal(s, defaultAction(s))) out.push('default action is illegal');
  }
  return out;
}

function checked(): { onStep: (s: GameState, a: Action) => void; problems: string[] } {
  const problems: string[] = [];
  return {
    problems,
    onStep: (s, a) => {
      for (const v of violations(s)) problems.push(`seed ${s.seed} round ${s.round} after ${a.type}: ${v}`);
    },
  };
}

/** Picks a uniformly random legal action from its own seeded stream. */
function randomPolicy(seed: number): Policy {
  let rng = seed >>> 0;
  return (s) => {
    const actions = legalActions(s);
    const [r, next] = nextRandom(rng);
    rng = next;
    return actions[Math.floor(r * actions.length)];
  };
}

describe('full games', { timeout: 120_000 }, () => {
  it('200 four-bot games all finish with a winner and keep every invariant', () => {
    const check = checked();
    for (let seed = 1; seed <= 200; seed++) expect(simulateGame(seed, 4, check).winner).not.toBeNull();
    expect(check.problems).toEqual([]);
  });

  it('100 two-bot games all finish', () => {
    const check = checked();
    for (let seed = 1; seed <= 100; seed++) expect(simulateGame(seed, 2, check).winner).not.toBeNull();
    expect(check.problems).toEqual([]);
  });

  it('100 games of random legal actions never break the rules', () => {
    const check = checked();
    for (let seed = 1; seed <= 100; seed++) {
      const start = createGame({ seed, players: DEFAULT_SEATS.slice(0, 2 + (seed % 3)) });
      expect(playOut(start, { policy: randomPolicy(seed * 31), onStep: check.onStep }).winner).not.toBeNull();
    }
    expect(check.problems).toEqual([]);
  });

  it('timeouts (default actions only) still lead to a finished game', () => {
    const check = checked();
    const end = playOut(createGame({ seed: 5, players: DEFAULT_SEATS }), { policy: defaultAction, onStep: check.onStep });
    expect(end.winner?.reason).toBe('RICHEST');
    expect(check.problems).toEqual([]);
  });

  it('replays identically from the same seed', () => {
    expect(simulateGame(77, 4)).toEqual(simulateGame(77, 4));
  });

  it('every win condition shows up across many bot games', () => {
    const reasons = new Set<string>();
    for (let seed = 1; seed <= 2_000 && reasons.size < 5; seed++) reasons.add(simulateGame(seed, 4).winner!.reason);
    expect([...reasons].sort()).toEqual(['LAST_STANDING', 'RICHEST', 'SIDE_SWEEP', 'TRIPLE_CROWN', 'WONDER_COLLECTOR']);
  });
});
