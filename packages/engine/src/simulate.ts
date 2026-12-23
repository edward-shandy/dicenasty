import { botAction } from './bot.js';
import { createGame, step, type NewGameOptions } from './engine.js';
import type { Action, GameState } from './types.js';

export type Policy = (state: GameState) => Action;

export interface PlayOutOptions {
  policy?: Policy;
  maxSteps?: number;
  /** Called after every step, e.g. to assert invariants in tests. */
  onStep?: (state: GameState, action: Action) => void;
}

/** Plays a game to the end with one policy for every seat. */
export function playOut(state: GameState, { policy = botAction, maxSteps = 50_000, onStep }: PlayOutOptions = {}): GameState {
  let s = state;
  for (let n = 0; !s.winner; n++) {
    if (n >= maxSteps) throw new Error(`Game did not finish within ${maxSteps} steps (seed ${s.seed})`);
    const action = policy(s);
    s = step(s, action);
    onStep?.(s, action);
  }
  return s;
}

export const DEFAULT_SEATS: NewGameOptions['players'] = [
  { id: 'p1', name: 'Corgi', token: 'corgi' },
  { id: 'p2', name: 'Cat', token: 'cat' },
  { id: 'p3', name: 'Penguin', token: 'penguin' },
  { id: 'p4', name: 'Turtle', token: 'turtle' },
];

export function simulateGame(seed: number, playerCount = 4, options: PlayOutOptions = {}, config: NewGameOptions['config'] = {}): GameState {
  return playOut(createGame({ seed, players: DEFAULT_SEATS.slice(0, playerCount), config }), options);
}
