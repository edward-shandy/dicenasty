/** Grid search over BOT_TUNING: `npx tsx scripts/tune.ts` prints normal-vs-easy strength per setting. */
import { BOT_TUNING, botAction, type BotLevel } from '../src/bot.js';
import { simulateGame } from '../src/simulate.js';
import type { GameState } from '../src/types.js';

function strength(games: number, levels: BotLevel[]): number {
  let wins = 0;
  for (let seed = 1; seed <= games; seed++) {
    const shift = seed % 4;
    const levelOf = (seat: number) => levels[(seat + shift) % 4];
    const end = simulateGame(seed, 4, { policy: (s: GameState) => botAction(s, levelOf(s.players.findIndex((p) => p.id === s.pending!.playerId))) });
    if (levelOf(end.players.findIndex((p) => p.id === end.winner!.playerId)) === levels[0]) wins++;
  }
  return wins / games / 0.25;
}

const grid: Partial<typeof BOT_TUNING>[] = JSON.parse(process.argv[2] ?? '[{}]');
const base = { ...BOT_TUNING };
for (const tweak of grid) {
  Object.assign(BOT_TUNING, base, tweak);
  console.log(JSON.stringify(tweak), strength(Number(process.argv[3] ?? 400), [(process.argv[4] ?? 'normal') as BotLevel, 'easy', 'easy', 'easy']).toFixed(2));
}
