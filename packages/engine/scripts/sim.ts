/**
 * Balance report: `npm run sim -- [games] [players] [levels] [teams]` plays bot games and prints outcomes.
 * End with the word `teams` for 2v2.
 * `gear=legend`, `gear=hana`, `gear=legend+star`, `gear=raka+lv10` … hands one player (a different seat every game) a card and a die,
 * and prints how often they, or their side, win.
 * `levels` is a comma list such as `normal,easy,easy,easy`; mixed lists rotate seats every game, so
 * "wins by level" measures the bot and not the seat.
 */
import { botAction, type BotLevel } from '../src/bot.js';
import { BOARD, isProperty } from '../src/data/board.js';
import { newReaches } from '../src/rules.js';
import { createGame } from '../src/engine.js';
import { DEFAULT_SEATS, playOut } from '../src/simulate.js';
import { DIE_IDS, HERO_IDS, type DieId, type Gear, type Grade, type HeroId } from '../src/data/gear.js';
import type { GameEvent, GameState, WinReason } from '../src/types.js';

const games = Number(process.argv[2] ?? 1000);
const players = Number(process.argv[3] ?? 4);
const levels = (process.argv[4] ?? 'normal').split(',') as BotLevel[];
while (levels.length < players) levels.push(levels[levels.length - 1]);
const teams = process.argv.includes('teams');
/** `from=2001` starts at that seed, so a long run can be split over several processes. */
const from = Number(process.argv.find((a) => a.startsWith('from='))?.slice(5) ?? 1);
const mixed = new Set(levels).size > 1;
const gearWord = process.argv.find((a) => a.startsWith('gear='))?.slice(5);
const gear: Gear = {};
for (const part of gearWord?.split('+') ?? []) {
  if (DIE_IDS.includes(part as DieId)) gear.die = part as DieId;
  else if (/^lv\d+$/.test(part)) gear.level = Number(part.slice(2));
  else if (HERO_IDS.includes(part as HeroId)) gear.hero = part as HeroId;
  else gear.grade = part as Grade;
}
// A hero always comes with a card, and with it the luck.
if (gear.hero) gear.grade ??= 'mythic';
let gearWins = 0;
const levelWins = new Map<BotLevel, number>();
const levelSeats = new Map<BotLevel, number>();

const reasons: Record<WinReason, number> = { LAST_STANDING: 0, TRIPLE_CROWN: 0, SIDE_SWEEP: 0, WONDER_COLLECTOR: 0, RICHEST: 0 };
const seatWins = Array<number>(players).fill(0);
const rounds: number[] = [];
const takeovers: number[] = [];
const bankruptcies: number[] = [];
const warnings: number[] = [];
const rentByTile = new Map<number, number>();
let actions = 0;

const started = Date.now();
for (let seed = from; seed < from + games; seed++) {
  let takeoverCount = 0;
  let bankruptCount = 0;
  let warningCount = 0;
  let before: GameState | null = null;
  const shift = mixed ? seed % players : 0;
  const levelOf = (seat: number) => levels[(seat + shift) % players];
  for (let i = 0; i < players; i++) levelSeats.set(levelOf(i), (levelSeats.get(levelOf(i)) ?? 0) + 1);
  const policy = (s: GameState) => botAction(s, levelOf(s.players.findIndex((p) => p.id === s.pending!.playerId)));
  const geared = seed % players;
  const seats = DEFAULT_SEATS.slice(0, players).map((p, i) => (gearWord && i === geared ? { ...p, gear } : p));
  const end = playOut(createGame({ seed, players: seats, config: { teams } }), {
    policy,
    onStep: (s) => {
      actions++;
      if (before) warningCount += newReaches(before, s).length;
      before = s;
      for (const e of s.events as GameEvent[]) {
        if (e.type === 'TAKEOVER') takeoverCount++;
        if (e.type === 'BANKRUPT') bankruptCount++;
        if (e.type === 'RENT_PAID') rentByTile.set(e.tile, (rentByTile.get(e.tile) ?? 0) + e.amount);
      }
    },
  });
  reasons[end.winner!.reason]++;
  const winnerSeat = end.players.findIndex((p) => p.id === end.winner!.playerId);
  seatWins[winnerSeat]++;
  if (winnerSeat === geared || (teams && winnerSeat % 2 === geared % 2)) gearWins++;
  levelWins.set(levelOf(winnerSeat), (levelWins.get(levelOf(winnerSeat)) ?? 0) + 1);
  rounds.push(end.round);
  takeovers.push(takeoverCount);
  bankruptcies.push(bankruptCount);
  warnings.push(warningCount);
}

const avg = (xs: number[]) => (xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(1);
const pct = (n: number) => `${((n / games) * 100).toFixed(1)}%`;
const sorted = [...rounds].sort((a, b) => a - b);

console.log(`\n${games} games, ${players} bots (${levels.join(', ')}), ${Date.now() - started} ms, ${(actions / games).toFixed(0)} actions/game\n`);
console.log('Win reasons');
for (const [reason, n] of Object.entries(reasons)) console.log(`  ${reason.padEnd(17)} ${String(n).padStart(5)}  ${pct(n)}`);
if (gearWord) console.log(`\nWith ${gearWord}: ${pct(gearWins)} of games (a fair share is ${teams ? '50.0' : (100 / players).toFixed(1)}%)`);
if (mixed) {
  console.log('\nWins by level (share of games it won ÷ share of seats it had)');
  for (const [level, seats] of levelSeats) {
    const won = levelWins.get(level) ?? 0;
    console.log(`  ${level.padEnd(7)} ${pct(won)} of games, ${(won / games / (seats / (games * players))).toFixed(2)}× its fair share`);
  }
}
console.log('\nWins by seat');
seatWins.forEach((n, i) => console.log(`  seat ${i + 1}  ${String(n).padStart(5)}  ${pct(n)}`));
if (teams) console.log(`  team 1+3 ${pct(seatWins[0] + seatWins[2])}  team 2+4 ${pct(seatWins[1] + seatWins[3])}`);
console.log(`\nRounds      avg ${avg(rounds)}  median ${sorted[Math.floor(games / 2)]}  p90 ${sorted[Math.floor(games * 0.9)]}`);
console.log(`Takeovers   avg ${avg(takeovers)} per game`);
console.log(`Bankrupts   avg ${avg(bankruptcies)} per game`);
console.log(`One away    avg ${avg(warnings)} warnings per game, ${pct(warnings.filter((n) => n > 0).length)} of games have one`);
console.log('\nTop rent earners (total across all games)');
[...rentByTile.entries()]
  .sort((a, b) => b[1] - a[1])
  .slice(0, 8)
  .forEach(([tile, total]) => {
    const t = BOARD[tile];
    console.log(`  ${(isProperty(t) ? t.name : String(tile)).padEnd(17)} $${(total / games).toFixed(0)} per game`);
  });
