/**
 * Explorer-skill balance: `npx tsx scripts/tokens.ts [games] [level]` rotates the four tokens through the
 * seats so each token's win share measures its skill, not its turn order.
 */
import { botAction, type BotLevel } from '../src/bot.js';
import { createGame } from '../src/engine.js';
import { playOut } from '../src/simulate.js';
import type { TokenId } from '../src/types.js';

const games = Number(process.argv[2] ?? 2000);
const level = (process.argv[3] ?? 'normal') as BotLevel;
const tokens: TokenId[] = ['corgi', 'cat', 'penguin', 'turtle'];

for (const skills of [false, true]) {
  const wins: Record<string, number> = {};
  for (let seed = 1; seed <= games; seed++) {
    const order = tokens.map((_, i) => tokens[(i + seed) % 4]);
    const start = createGame({ seed, players: order.map((token, i) => ({ id: `p${i + 1}`, name: token, token })), config: { skills } });
    const end = playOut(start, { policy: (s) => botAction(s, level) });
    const token = end.players.find((p) => p.id === end.winner!.playerId)!.token;
    wins[token] = (wins[token] ?? 0) + 1;
  }
  console.log(`skills ${skills ? 'on ' : 'off'} (${level}): ` + tokens.map((t) => `${t} ${((100 * (wins[t] ?? 0)) / games).toFixed(1)}%`).join('  '));
}
