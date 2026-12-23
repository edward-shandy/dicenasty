import { GROUPS, SIDES, WONDER_TILES, isCountry, propertyTile } from './data/board.js';
import { ECONOMY } from './data/economy.js';
import { SKILL_OF, WORLD, type SkillId, type WorldEventId } from './data/world.js';
import type { BuildOption, GameState, GroupId, Level, Player, PlayerId, PropertyTile, TeamId, WinReason } from './types.js';

/** The player's team in 2v2, or null when everyone plays alone. */
export const teamOf = (state: GameState, playerId: PlayerId): TeamId | null => state.players.find((p) => p.id === playerId)?.team ?? null;

/** Whether two players are on the same side; everyone is on their own. */
export function allied(state: GameState, a: PlayerId, b: PlayerId): boolean {
  if (a === b) return true;
  const team = teamOf(state, a);
  return team !== null && team === teamOf(state, b);
}

/** The other player of a 2v2 team, or null. */
export const partnerOf = (state: GameState, playerId: PlayerId): Player | null =>
  state.players.find((p) => p.id !== playerId && allied(state, p.id, playerId)) ?? null;

/** Everyone who wins if this player does: just them, or both partners. */
export const sideOf = (state: GameState, playerId: PlayerId): Player[] => state.players.filter((p) => allied(state, p.id, playerId));

/** Whether a tile belongs to this player or their partner. */
export const heldBySide = (state: GameState, playerId: PlayerId, index: number): boolean => {
  const owner = state.properties[index]?.owner;
  return owner !== undefined && allied(state, owner, playerId);
};

/** Highest non-Landmark level this player may build right now. */
export const buildCap = (player: Player): Level =>
  Math.min(ECONOMY.maxBuyLevel, ECONOMY.firstLapMaxLevel + player.laps) as Level;

/** Money is always a multiple of 10 so the UI never shows odd cents. */
export const round10 = (n: number): number => Math.round(n / 10) * 10;

/** The world event in force, if it is `id`. */
export const worldEvent = (state: GameState, id: WorldEventId) => (state.world?.active?.id === id ? state.world.active : null);

/** Whether this player's token perk applies in this game. */
export const hasSkill = (state: GameState, player: Player, skill: SkillId): boolean => state.config.skills && SKILL_OF[player.token] === skill;

/** Share of the normal building price charged right now (Construction Boom discounts buildings, never land). */
export const buildRate = (state: GameState): number => (worldEvent(state, 'CONSTRUCTION_BOOM') ? WORLD.constructionRate : 1);

/** Total price of a property at a level, land included; `rate` scales only the buildings. */
export function levelCost(tile: PropertyTile, level: Level, rate = 1): number {
  if (!isCountry(tile)) return tile.price;
  let build = 0;
  for (let l = 1; l <= level; l++) build += tile.price * ECONOMY.buildCostRate[l];
  return round10(tile.price + build * rate);
}

export const upgradeCost = (tile: PropertyTile, from: Level, to: Level, rate = 1): number => levelCost(tile, to, rate) - levelCost(tile, from, rate);

/** What the owner has put into a tile; base for takeover, tax and forced sales. */
export function investedValue(state: GameState, index: number): number {
  const prop = state.properties[index];
  return prop ? levelCost(propertyTile(index), prop.level) : 0;
}

export const ownedTiles = (state: GameState, playerId: PlayerId): number[] =>
  Object.entries(state.properties)
    .filter(([, p]) => p.owner === playerId)
    .map(([i]) => Number(i))
    .sort((a, b) => a - b);

export const ownedCountries = (state: GameState, playerId: PlayerId): number[] =>
  ownedTiles(state, playerId).filter((i) => isCountry(propertyTile(i)));

/** Countries of a player and, in 2v2, their partner. */
export const sideCountries = (state: GameState, playerId: PlayerId): number[] =>
  Object.keys(state.properties)
    .map(Number)
    .filter((i) => isCountry(propertyTile(i)) && heldBySide(state, playerId, i))
    .sort((a, b) => a - b);

/** Whether this player holds every tile; partners count as one. */
export const ownsAll = (state: GameState, playerId: PlayerId, tiles: readonly number[]): boolean => tiles.every((i) => heldBySide(state, playerId, i));

export function ownsGroup(state: GameState, playerId: PlayerId, group: GroupId): boolean {
  return ownsAll(state, playerId, GROUPS[group]);
}

/** Wonders this player holds, together with their partner in 2v2. */
export const wondersOwned = (state: GameState, playerId: PlayerId): number =>
  WONDER_TILES.filter((i) => heldBySide(state, playerId, i)).length;

export function rentFor(state: GameState, index: number): number {
  const prop = state.properties[index];
  if (!prop) return 0;
  const tile = propertyTile(index);
  if (!isCountry(tile)) {
    const week = worldEvent(state, 'WONDER_WEEK') ? WORLD.wonderRent : 1;
    return ECONOMY.wonderRent[wondersOwned(state, prop.owner)] * 2 ** prop.festival * week;
  }
  const group = ownsGroup(state, prop.owner, tile.group) ? ECONOMY.groupRentMultiplier : 1;
  const season = worldEvent(state, 'TOURIST_SEASON')?.group === tile.group ? WORLD.touristRent : 1;
  return round10(tile.price * ECONOMY.rentRate[prop.level] * group * season * 2 ** prop.festival);
}

export const takeoverCost = (state: GameState, index: number): number =>
  round10(investedValue(state, index) * (worldEvent(state, 'MARKET_CRASH') ? WORLD.crashTakeover : ECONOMY.takeoverMultiplier));

export const propertyValue = (state: GameState, playerId: PlayerId): number =>
  ownedTiles(state, playerId).reduce((sum, i) => sum + investedValue(state, i), 0);

export const netWorth = (state: GameState, player: Player): number => player.cash + propertyValue(state, player.id);

/** What a player and their partner are worth together. */
export const sideWorth = (state: GameState, playerId: PlayerId): number =>
  sideOf(state, playerId).reduce((sum, p) => sum + netWorth(state, p), 0);

/** Levels a player can afford when buying an empty tile, capped by their laps. */
export function buyOptions(tile: PropertyTile, player: Player, rate = 1): BuildOption[] {
  const maxLevel = isCountry(tile) ? buildCap(player) : 0;
  const options: BuildOption[] = [];
  for (let l = 0; l <= maxLevel; l++) {
    const level = l as Level;
    const cost = levelCost(tile, level, rate);
    if (cost <= player.cash) options.push({ level, cost });
  }
  return options;
}

/** Levels a player can afford on their own or their partner's tile; Landmark only once it is a Hotel. */
export function upgradeOptions(state: GameState, index: number, player: Player): BuildOption[] {
  const prop = state.properties[index];
  const tile = propertyTile(index);
  if (!prop || !isCountry(tile) || prop.level >= ECONOMY.landmarkLevel) return [];
  const targets: Level[] = [];
  if (prop.level === ECONOMY.maxBuyLevel) targets.push(ECONOMY.landmarkLevel);
  else for (let l = prop.level + 1; l <= buildCap(player); l++) targets.push(l as Level);
  return targets
    .map((level) => ({ level, cost: upgradeCost(tile, prop.level, level, buildRate(state)) }))
    .filter((o) => o.cost <= player.cash);
}

/** Returns how this player (with their partner, in 2v2) has won on ownership, if they have. */
export function ownershipWin(state: GameState, playerId: PlayerId): WinReason | null {
  const completeGroups = (Object.keys(GROUPS) as unknown as GroupId[]).filter((g) => ownsGroup(state, playerId, Number(g) as GroupId));
  if (completeGroups.length >= 3) return 'TRIPLE_CROWN';
  if (SIDES.some((side) => ownsAll(state, playerId, side))) return 'SIDE_SWEEP';
  if (ownsAll(state, playerId, WONDER_TILES)) return 'WONDER_COLLECTOR';
  return null;
}
