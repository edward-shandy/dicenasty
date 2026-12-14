import { DEFAULT_SEATS, createGame, diceFrom, step } from '../src/index.js';
import type { Action, GameConfig, GameState, Level, Parity, PlayerId } from '../src/index.js';

type ActionInput = Action extends infer A ? (A extends Action ? Omit<A, 'playerId'> : never) : never;

/** A game with the classic rules (no skills, no world events) unless `config` turns them on. */
export function game(players = 2, config?: Partial<GameConfig>, seed = 42): GameState {
  return createGame({ seed, players: DEFAULT_SEATS.slice(0, players), config: { skills: false, events: false, ...config } });
}

/** Returns a copy whose next two dice are exactly a and b. */
export function forceDice(s: GameState, a: number, b: number): GameState {
  for (let candidate = 1; candidate < 1_000_000; candidate++) {
    const [dice] = diceFrom(candidate);
    if (dice[0] === a && dice[1] === b) return { ...s, rng: candidate };
  }
  throw new Error(`No rng state rolls ${a}+${b}`);
}

/** Current decider acts. */
export const act = (s: GameState, action: ActionInput): GameState =>
  step(s, { ...action, playerId: s.pending!.playerId } as Action);

export const roll = (s: GameState, a: number, b: number, aim?: Parity): GameState =>
  act(forceDice(s, a, b), aim ? { type: 'ROLL', aim } : { type: 'ROLL' });

export const player = (s: GameState, id: PlayerId) => s.players.find((p) => p.id === id)!;

export function own(s: GameState, owner: PlayerId, tiles: number[], level: Level = 0, festival = 0): GameState {
  for (const tile of tiles) s.properties[tile] = { owner, level, festival };
  return s;
}

export function placeAt(s: GameState, id: PlayerId, position: number): GameState {
  player(s, id).position = position;
  return s;
}

export const eventTypes = (s: GameState): string[] => s.events.map((e) => e.type);
