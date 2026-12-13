import { describe, expect, it } from 'vitest';
import { BOT_LEVELS, botAction, createGame, isLegal, simulateGame, step, DEFAULT_SEATS } from '../src/index.js';
import type { BotLevel, GameState } from '../src/index.js';

const seatsAt = (levels: BotLevel[], shift: number) => (s: GameState) =>
  botAction(s, levels[(s.players.findIndex((p) => p.id === s.pending!.playerId) + shift) % levels.length]);

describe('bots', () => {
  it.each(BOT_LEVELS)('the %s bot only ever picks legal actions', (level) => {
    for (let seed = 1; seed <= 40; seed++) {
      simulateGame(seed, 4, {
        policy: (s) => {
          const action = botAction(s, level);
          if (!isLegal(s, action)) throw new Error(`seed ${seed}: illegal ${JSON.stringify(action)}`);
          return action;
        },
      });
    }
  });

  it('is deterministic for the same state', () => {
    const s = createGame({ seed: 9, players: DEFAULT_SEATS });
    for (const level of BOT_LEVELS) expect(botAction(s, level)).toEqual(botAction(s, level));
  });

  it('the normal bot beats easy bots more often than its fair share', () => {
    let wins = 0;
    const games = 240;
    for (let seed = 1; seed <= games; seed++) {
      const shift = seed % 4;
      const levels: BotLevel[] = ['normal', 'easy', 'easy', 'easy'];
      const end = simulateGame(seed, 4, { policy: seatsAt(levels, shift) });
      const winnerSeat = end.players.findIndex((p) => p.id === end.winner!.playerId);
      if (levels[(winnerSeat + shift) % 4] === 'normal') wins++;
    }
    expect(wins / games).toBeGreaterThan(0.3);
  });

  it('the hard bot aims some of its rolls', () => {
    let aimed = 0;
    let s = createGame({ seed: 5, players: DEFAULT_SEATS });
    for (let n = 0; n < 400 && !s.winner; n++) {
      const action = botAction(s, 'hard');
      if (action.type === 'ROLL' && action.aim) aimed++;
      s = step(s, action);
    }
    expect(aimed).toBeGreaterThan(3);
  });
});
