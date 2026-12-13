/** Balance report: `npm run sim -- [games] [players]` plays bot-vs-bot games and prints outcomes. */
import { BOARD, isProperty } from '../src/data/board.js';
import { simulateGame } from '../src/simulate.js';
import type { GameEvent, WinReason } from '../src/types.js';

const games = Number(process.argv[2] ?? 1000);
const players = Number(process.argv[3] ?? 4);

const reasons: Record<WinReason, number> = { LAST_STANDING: 0, TRIPLE_CROWN: 0, SIDE_SWEEP: 0, WONDER_COLLECTOR: 0, RICHEST: 0 };
const seatWins = Array<number>(players).fill(0);
const rounds: number[] = [];
const takeovers: number[] = [];
const bankruptcies: number[] = [];
const rentByTile = new Map<number, number>();
let actions = 0;

const started = Date.now();
for (let seed = 1; seed <= games; seed++) {
  let takeoverCount = 0;
  let bankruptCount = 0;
  const end = simulateGame(seed, players, {
    onStep: (s) => {
      actions++;
      for (const e of s.events as GameEvent[]) {
        if (e.type === 'TAKEOVER') takeoverCount++;
        if (e.type === 'BANKRUPT') bankruptCount++;
        if (e.type === 'RENT_PAID') rentByTile.set(e.tile, (rentByTile.get(e.tile) ?? 0) + e.amount);
      }
    },
  });
  reasons[end.winner!.reason]++;
  seatWins[end.players.findIndex((p) => p.id === end.winner!.playerId)]++;
  rounds.push(end.round);
  takeovers.push(takeoverCount);
  bankruptcies.push(bankruptCount);
}

const avg = (xs: number[]) => (xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(1);
const pct = (n: number) => `${((n / games) * 100).toFixed(1)}%`;
const sorted = [...rounds].sort((a, b) => a - b);

console.log(`\n${games} games, ${players} bots, ${Date.now() - started} ms, ${(actions / games).toFixed(0)} actions/game\n`);
console.log('Win reasons');
for (const [reason, n] of Object.entries(reasons)) console.log(`  ${reason.padEnd(17)} ${String(n).padStart(5)}  ${pct(n)}`);
console.log('\nWins by seat');
seatWins.forEach((n, i) => console.log(`  seat ${i + 1}  ${String(n).padStart(5)}  ${pct(n)}`));
console.log(`\nRounds      avg ${avg(rounds)}  median ${sorted[Math.floor(games / 2)]}  p90 ${sorted[Math.floor(games * 0.9)]}`);
console.log(`Takeovers   avg ${avg(takeovers)} per game`);
console.log(`Bankrupts   avg ${avg(bankruptcies)} per game`);
console.log('\nTop rent earners (total across all games)');
[...rentByTile.entries()]
  .sort((a, b) => b[1] - a[1])
  .slice(0, 8)
  .forEach(([tile, total]) => {
    const t = BOARD[tile];
    console.log(`  ${(isProperty(t) ? t.name : String(tile)).padEnd(17)} $${(total / games).toFixed(0)} per game`);
  });
