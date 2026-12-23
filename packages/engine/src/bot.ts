import { GROUPS, SIDES, TILE_COUNT, WONDER_TILES, isCountry, isProperty, propertyTile, tileAt } from './data/board.js';
import { ECONOMY } from './data/economy.js';
import { currentPlayer } from './engine.js';
import { allied, hasSkill, heldBySide, investedValue, ownershipWin, rentFor, round10, upgradeOptions, wondersOwned } from './rules.js';
import type { Action, BuildOption, GameState, Level, Parity, Player, PlayerId } from './types.js';

export type BotLevel = 'easy' | 'normal' | 'hard';
export const BOT_LEVELS: readonly BotLevel[] = ['easy', 'normal', 'hard'];

/** Cash the easy bot keeps after spending, so one bad rent doesn't bankrupt it. */
export const BOT_RESERVE = 4_000;

/** Chance of each dice total (2..12) with two fair dice. */
const TOTAL_ODDS = Array.from({ length: 13 }, (_, t) => (t < 2 ? 0 : (6 - Math.abs(t - 7)) / 36));

/** A deterministic 0..1 value from the game state, so bots vary without touching the engine's RNG. */
function noise(state: GameState, salt: number): number {
  let h = (state.rng ^ Math.imul(salt + 1, 0x9e3779b1) ^ Math.imul(state.round, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
  return ((h ^ (h >>> 15)) >>> 0) / 2 ** 32;
}

const withOwner = (state: GameState, tile: number, owner: PlayerId, level: Level = 0): GameState => ({
  ...state,
  properties: { ...state.properties, [tile]: { owner, level: state.properties[tile]?.level ?? level, festival: state.properties[tile]?.festival ?? 0 } },
});

// ---------------------------------------------------------------- reading the board

/** The biggest rival rent within one roll of `from`, weighted toward likely totals: the bill to be ready for. */
export function dangerAhead(state: GameState, me: PlayerId, from: number): number {
  let worst = 0;
  let expected = 0;
  for (let t = 2; t <= 12; t++) {
    const index = (from + t) % TILE_COUNT;
    const prop = state.properties[index];
    if (!prop || allied(state, prop.owner, me)) continue;
    const rent = rentFor(state, index);
    worst = Math.max(worst, rent);
    expected += rent * TOTAL_ODDS[t];
  }
  return Math.max(worst * 0.6, expected * 3);
}

/** Knobs for the normal and hard bots, tuned with `npm run sim`. */
export const BOT_TUNING = { reserveScale: 0.5, reserveFloor: 1_500, landKeep: 0.7, buildKeep: 0.6, setKeep: 0.6, costWeight: 0.35, takeoverValue: 0.7, takeoverKeep: 0.9, catAimMargin: 3_000 };

/** Cash to hold back: enough for the likely rent ahead, never less than a bail and a bit. */
function reserveFor(state: GameState, me: Player, from = me.position): number {
  const lateGame = state.round >= state.config.maxRounds - 2;
  const danger = dangerAhead(state, me.id, from) * BOT_TUNING.reserveScale * (lateGame ? 0.7 : 1);
  return round10(Math.min(14_000, Math.max(BOT_TUNING.reserveFloor, danger + 800)));
}

/**
 * What owning a tile is worth to a player, in dollars, beyond its price: finishing or blocking a colour
 * group, collecting Wonders, closing in on a side of the board, or winning outright.
 */
export function strategicValue(state: GameState, me: PlayerId, index: number): number {
  const tile = propertyTile(index);
  if (ownershipWin(withOwner(state, index, me), me)) return 1_000_000;
  let value = 0;
  // Partners collect together, so what either holds counts as ours.
  const owner = (i: number) => state.properties[i]?.owner;
  const ours = (i: number) => heldBySide(state, me, i);

  if (isCountry(tile)) {
    const group = GROUPS[tile.group].filter((i) => i !== index);
    const mine = group.filter(ours).length;
    const rivals = new Set(group.filter((i) => owner(i) && !ours(i)).map((i) => state.players.findIndex((p) => allied(state, p.id, owner(i)!))));
    if (rivals.size === 0) value += mine === group.length ? tile.price * 3 : tile.price * 0.6 * (mine + 1);
    // Taking the last piece a single rival needs stops their double rent.
    if (rivals.size === 1 && group.every((i) => owner(i) && !ours(i))) value += tile.price * 1.6;
  } else {
    const held = wondersOwned(state, me);
    value += tile.price * (0.5 + 0.7 * held);
    const rivalWonders = Math.max(0, ...state.players.filter((p) => !allied(state, p.id, me)).map((p) => wondersOwned(state, p.id)));
    if (rivalWonders === WONDER_TILES.length - 1) value += 25_000;
  }

  // A side of the board almost all ours is close to a Side Sweep; almost all a rival's needs blocking.
  const side = SIDES.find((s) => s.includes(index))!;
  const rest = side.filter((i) => i !== index);
  const mineOnSide = rest.filter(ours).length;
  if (rest.every((i) => !owner(i) || ours(i))) value += mineOnSide * tile.price * 0.25;
  for (const p of state.players) {
    if (p.bankrupt || allied(state, p.id, me)) continue;
    if (ownershipWin(withOwner(state, index, p.id), p.id)) value += 40_000;
  }
  return value;
}

/** Rent the tile would earn at a level, counting a full colour group. */
function rentAt(state: GameState, me: PlayerId, index: number, level: Level): number {
  const tile = propertyTile(index);
  if (!isCountry(tile)) return ECONOMY.wonderRent[Math.min(4, wondersOwned(state, me) + 1)];
  const group = GROUPS[tile.group].every((i) => i === index || heldBySide(state, me, i)) ? ECONOMY.groupRentMultiplier : 1;
  return tile.price * ECONOMY.rentRate[level] * group;
}

/** How much a landing on `index` helps (positive) or hurts (negative) this player, for aiming dice. */
function landingScore(state: GameState, me: Player, index: number): number {
  const tile = tileAt(index);
  if (!isProperty(tile)) {
    if (tile.kind === 'tax') return -0.1 * 20_000;
    if (tile.kind === 'island') return -800;
    if (tile.kind === 'jet' || tile.kind === 'festival') return 600;
    return 200;
  }
  const prop = state.properties[index];
  if (!prop) return me.cash - tile.price > 1_500 ? 300 + strategicValue(state, me.id, index) * 0.4 : 0;
  if (allied(state, prop.owner, me.id)) return upgradeOptions(state, index, me).length ? 400 : 100;
  return -rentFor(state, index);
}

// ---------------------------------------------------------------- choices

function pickBuild(state: GameState, me: Player, index: number, options: BuildOption[], baseLevel: Level): BuildOption | undefined {
  if (!options.length) return undefined;
  const reserve = reserveFor(state, me);
  const strategic = strategicValue(state, me.id, index);
  const tile = propertyTile(index);
  const ownsSet = isCountry(tile) && GROUPS[tile.group].every((i) => i === index || heldBySide(state, me.id, i));
  // Spend more freely on a full set (double rent) and less on lone tiles early, when land is still for sale.
  const unsold = Object.keys(state.properties).length < 18;
  const keep = reserve * (ownsSet ? BOT_TUNING.setKeep : unsold && baseLevel === 0 ? BOT_TUNING.landKeep : BOT_TUNING.buildKeep);
  let best: BuildOption | undefined;
  let bestScore = 0;
  for (const o of options) {
    if (o.level === baseLevel && baseLevel !== 0) continue;
    const left = me.cash - o.cost;
    const tight = o.level === options[0].level && strategic > tile.price ? reserve * 0.55 : keep;
    if (left < tight) continue;
    const rent = rentAt(state, me.id, index, o.level);
    // Value of a level: rent it earns over the rest of the game, plus what the tile itself means for us.
    const roundsLeft = Math.max(2, state.config.maxRounds - state.round);
    const score = rent * Math.min(6, roundsLeft * 0.45) + (baseLevel === 0 ? strategic + tile.price * 0.4 : 0) - o.cost * BOT_TUNING.costWeight;
    if (score > bestScore) {
      best = o;
      bestScore = score;
    }
  }
  return best;
}

/** The parity worth aiming for, or none when the two differ by less than `margin` dollars of expected value. */
function bestAimFor(state: GameState, me: Player, margin = 150): Parity | undefined {
  const ev = (parity: Parity) => {
    let sum = 0;
    let weight = 0;
    for (let t = 2; t <= 12; t++) {
      if ((t % 2 === 0 ? 'even' : 'odd') !== parity) continue;
      sum += landingScore(state, me, (me.position + t) % TILE_COUNT) * TOTAL_ODDS[t];
      weight += TOTAL_ODDS[t];
    }
    return sum / weight;
  };
  const odd = ev('odd');
  const even = ev('even');
  if (Math.abs(odd - even) < margin) return undefined;
  return odd > even ? 'odd' : 'even';
}

/** The original greedy policy, made a little erratic: the easy bot. */
function easyAction(state: GameState): Action {
  const p = state.pending!;
  const me = currentPlayer(state);
  const playerId = p.playerId;
  const pass: Action = { type: 'PASS', playerId };
  const bestAffordable = (options: BuildOption[], cash: number) => [...options].reverse().find((o) => cash - o.cost >= BOT_RESERVE);
  const whim = noise(state, 7);

  switch (p.type) {
    case 'ROLL':
      return { type: 'ROLL', playerId };
    case 'STRANDED':
      return p.canPayBail && me.cash - p.bail >= BOT_RESERVE * 2 ? { type: 'PAY_BAIL', playerId } : { type: 'ROLL', playerId };
    case 'JET': {
      const target = p.tiles.filter((i) => isProperty(tileAt(i)) && !state.properties[i])[Math.floor(whim * 8)];
      return target !== undefined ? { type: 'PICK_TILE', playerId, tile: target } : { type: 'ROLL', playerId };
    }
    case 'BUY': {
      if (whim < 0.2) return pass;
      const option = bestAffordable(p.options, me.cash);
      return option ? { type: 'BUY', playerId, level: option.level } : pass;
    }
    case 'UPGRADE': {
      const option = bestAffordable(p.options, me.cash);
      return option && whim > 0.25 ? { type: 'BUILD', playerId, level: option.level } : pass;
    }
    case 'TAKEOVER':
      return whim < 0.3 && me.cash - p.cost >= BOT_RESERVE ? { type: 'TAKEOVER', playerId } : pass;
    case 'FESTIVAL':
      return { type: 'PICK_TILE', playerId, tile: p.tiles[Math.floor(whim * p.tiles.length)] };
    case 'FREE_UPGRADE':
    case 'DEAL':
    case 'TYPHOON':
      return { type: 'PICK_TILE', playerId, tile: p.tiles[Math.floor(whim * p.tiles.length)] };
  }
}

/**
 * Picks a move for the player whose decision is pending.
 * - easy: the original greedy bot with some whims (skips buys, random festival picks).
 * - normal: values tiles by sets, Wonders and sides, keeps cash for the rent ahead, takes over with purpose.
 * - hard: normal, plus it aims its rolls with the ODD / EVEN gauge toward good landings.
 */
export function botAction(state: GameState, level: BotLevel = 'normal'): Action {
  const p = state.pending;
  if (!p) throw new Error('Game is over');
  if (level === 'easy') return easyAction(state);
  const me = currentPlayer(state);
  const playerId = p.playerId;
  const pass: Action = { type: 'PASS', playerId };

  switch (p.type) {
    case 'ROLL': {
      // Hard aims whenever it helps; a Normal Cat uses its Sharp Eye only when one parity is clearly better.
      const aim = level === 'hard' ? bestAimFor(state, me) : hasSkill(state, me, 'SHARP_EYE') ? bestAimFor(state, me, BOT_TUNING.catAimMargin) : undefined;
      return aim ? { type: 'ROLL', playerId, aim } : { type: 'ROLL', playerId };
    }
    case 'STRANDED': {
      // Late in the game, with rival hotels everywhere, the island is the safest place on the board.
      const danger = dangerAhead(state, me.id, me.position);
      const sitTight = danger > me.cash * 0.25 || state.round >= state.config.maxRounds - 3;
      return p.canPayBail && !sitTight && me.cash - p.bail >= reserveFor(state, me) * 1.2 ? { type: 'PAY_BAIL', playerId } : { type: 'ROLL', playerId };
    }
    case 'JET': {
      let best: { tile: number; score: number } | null = null;
      for (const i of p.tiles) {
        const tile = tileAt(i);
        if (!isProperty(tile)) continue;
        const prop = state.properties[i];
        let score = 0;
        if (!prop) score = me.cash - tile.price >= reserveFor(state, me, i) * 0.6 ? tile.price * 0.5 + strategicValue(state, me.id, i) : 0;
        else if (allied(state, prop.owner, me.id)) score = upgradeOptions(state, i, me).length ? rentFor(state, i) * 0.8 : 0;
        // Passing START on the way pays a salary.
        if (score > 0 && i < me.position) score += ECONOMY.salary;
        if (!best || score > best.score) best = { tile: i, score };
      }
      return best && best.score > 0 ? { type: 'PICK_TILE', playerId, tile: best.tile } : { type: 'ROLL', playerId };
    }
    case 'BUY': {
      const choice = pickBuild(state, me, p.tile, p.options, 0);
      if (choice) return { type: 'BUY', playerId, level: choice.level };
      // Winning or blocking a rival's win is worth going nearly broke for.
      return strategicValue(state, me.id, p.tile) >= 40_000 && p.options.length ? { type: 'BUY', playerId, level: p.options[0].level } : pass;
    }
    case 'UPGRADE': {
      const prop = state.properties[p.tile];
      const choice = pickBuild(state, me, p.tile, p.options, prop.level);
      return choice ? { type: 'BUILD', playerId, level: choice.level } : pass;
    }
    case 'TAKEOVER': {
      const after = withOwner(state, p.tile, me.id);
      if (ownershipWin(after, me.id)) return { type: 'TAKEOVER', playerId };
      const tile = propertyTile(p.tile);
      const prop = state.properties[p.tile];
      const gain = strategicValue(state, me.id, p.tile);
      // Breaking up the owner's full colour group also halves the rent they collect there.
      const breaksSet = isCountry(tile) && GROUPS[tile.group].every((i) => heldBySide(state, prop.owner, i));
      const value = rentAt(state, me.id, p.tile, prop.level) * Math.min(5, (state.config.maxRounds - state.round) * 0.4) + gain + (breaksSet ? tile.price * 2 : 0);
      const left = me.cash - p.cost;
      return value > p.cost * BOT_TUNING.takeoverValue && left >= reserveFor(state, me) * BOT_TUNING.takeoverKeep ? { type: 'TAKEOVER', playerId } : pass;
    }
    case 'FESTIVAL': {
      // The festival doubles rent; put it where rivals are most likely to land soon.
      const rivals = state.players.filter((r) => !allied(state, r.id, me.id) && !r.bankrupt);
      const score = (i: number) =>
        rentFor(state, i) *
        (0.3 + rivals.reduce((sum, r) => sum + (TOTAL_ODDS[(i - r.position + TILE_COUNT) % TILE_COUNT] ?? 0), 0));
      const tile = [...p.tiles].sort((a, b) => score(b) - score(a))[0];
      return { type: 'PICK_TILE', playerId, tile };
    }
    case 'FREE_UPGRADE': {
      const gain = (i: number) => {
        const prop = state.properties[i];
        const next = (prop.level === ECONOMY.maxBuyLevel ? ECONOMY.landmarkLevel : prop.level + 1) as Level;
        return rentAt(state, me.id, i, next) - rentAt(state, me.id, i, prop.level);
      };
      const tile = [...p.tiles].sort((a, b) => gain(b) - gain(a))[0];
      return { type: 'PICK_TILE', playerId, tile };
    }
    case 'DEAL': {
      // A deal pays only what the owner invested, so take the tile that means most to us and still leaves a reserve.
      const reserve = reserveFor(state, me) * 0.8;
      const scored = p.tiles
        .filter((i) => me.cash - investedValue(state, i) >= reserve || ownershipWin(withOwner(state, i, me.id), me.id))
        .map((i) => ({ i, score: strategicValue(state, me.id, i) + rentFor(state, i) * 3 }))
        .sort((a, b) => b.score - a.score);
      return scored.length ? { type: 'PICK_TILE', playerId, tile: scored[0].i } : pass;
    }
    case 'TYPHOON': {
      // Knock down the rival rent that would hurt most.
      const tile = [...p.tiles].sort((a, b) => rentFor(state, b) - rentFor(state, a))[0];
      return { type: 'PICK_TILE', playerId, tile };
    }
  }
}

/** A policy function for one difficulty, for simulations. */
export const botPolicy =
  (level: BotLevel) =>
  (state: GameState): Action =>
    botAction(state, level);

