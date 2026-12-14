/** Seat fairness per rules set: `npx tsx scripts/seats.ts [games] [players] [level]`. */
import { botAction, type BotLevel } from '../src/bot.js';
import { createGame } from '../src/engine.js';
import { DEFAULT_SEATS, playOut } from '../src/simulate.js';

const games = Number(process.argv[2] ?? 2000);
const players = Number(process.argv[3] ?? 2);
const level = (process.argv[4] ?? 'normal') as BotLevel;

for (const [skills, events] of [[false, false], [false, true], [true, false], [true, true]]) {
  const wins = Array<number>(players).fill(0);
  for (let seed = 1; seed <= games; seed++) {
    const start = createGame({ seed, players: DEFAULT_SEATS.slice(0, players), config: { skills, events } });
    const end = playOut(start, { policy: (s) => botAction(s, level) });
    wins[end.players.findIndex((p) => p.id === end.winner!.playerId)]++;
  }
  console.log(`skills ${skills ? 'on ' : 'off'} events ${events ? 'on ' : 'off'}: ` + wins.map((w, i) => `seat ${i + 1} ${((100 * w) / games).toFixed(1)}%`).join('  '));
}
