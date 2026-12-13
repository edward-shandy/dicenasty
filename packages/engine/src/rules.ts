import { GROUPS, SIDES, WONDER_TILES, isCountry, propertyTile } from './data/board.js';
import { ECONOMY } from './data/economy.js';
import type { BuildOption, GameState, GroupId, Level, Player, PlayerId, PropertyTile, WinReason } from './types.js';

/** Highest non-Landmark level this player may build right now. */
export const buildCap = (player: Player): Level =>
  Math.min(ECONOMY.maxBuyLevel, ECONOMY.firstLapMaxLevel + player.laps) as Level;

/** Money is always a multiple of 10 so the UI never shows odd cents. */
export const round10 = (n: number): number => Math.round(n / 10) * 10;

/** Total price of a property at a level, land included. */
export function levelCost(tile: PropertyTile, level: Level): number {
  if (!isCountry(tile)) return tile.price;
  let total = tile.price;
  for (let l = 1; l <= level; l++) total += tile.price * ECONOMY.buildCostRate[l];
  return round10(total);
}

export const upgradeCost = (tile: PropertyTile, from: Level, to: Level): number => levelCost(tile, to) - levelCost(tile, from);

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

export const ownsAll = (state: GameState, playerId: PlayerId, tiles: readonly number[]): boolean =>
  tiles.every((i) => state.properties[i]?.owner === playerId);

export function ownsGroup(state: GameState, playerId: PlayerId, group: GroupId): boolean {
  return ownsAll(state, playerId, GROUPS[group]);
}

export const wondersOwned = (state: GameState, playerId: PlayerId): number =>
  WONDER_TILES.filter((i) => state.properties[i]?.owner === playerId).length;

export function rentFor(state: GameState, index: number): number {
  const prop = state.properties[index];
  if (!prop) return 0;
  const tile = propertyTile(index);
  if (!isCountry(tile)) return ECONOMY.wonderRent[wondersOwned(state, prop.owner)] * 2 ** prop.festival;
  const group = ownsGroup(state, prop.owner, tile.group) ? ECONOMY.groupRentMultiplier : 1;
  return round10(tile.price * ECONOMY.rentRate[prop.level] * group * 2 ** prop.festival);
}

export const takeoverCost = (state: GameState, index: number): number =>
  round10(investedValue(state, index) * ECONOMY.takeoverMultiplier);

export const propertyValue = (state: GameState, playerId: PlayerId): number =>
  ownedTiles(state, playerId).reduce((sum, i) => sum + investedValue(state, i), 0);

export const netWorth = (state: GameState, player: Player): number => player.cash + propertyValue(state, player.id);

/** Levels a player can afford when buying an empty tile, capped by their laps. */
export function buyOptions(tile: PropertyTile, player: Player): BuildOption[] {
  const maxLevel = isCountry(tile) ? buildCap(player) : 0;
  const options: BuildOption[] = [];
  for (let l = 0; l <= maxLevel; l++) {
    const level = l as Level;
    const cost = levelCost(tile, level);
    if (cost <= player.cash) options.push({ level, cost });
  }
  return options;
}

/** Levels a player can afford on their own tile; Landmark only once it is a Hotel. */
export function upgradeOptions(state: GameState, index: number, player: Player): BuildOption[] {
  const prop = state.properties[index];
  const tile = propertyTile(index);
  if (!prop || !isCountry(tile) || prop.level >= ECONOMY.landmarkLevel) return [];
  const targets: Level[] = [];
  if (prop.level === ECONOMY.maxBuyLevel) targets.push(ECONOMY.landmarkLevel);
  else for (let l = prop.level + 1; l <= buildCap(player); l++) targets.push(l as Level);
  return targets
    .map((level) => ({ level, cost: upgradeCost(tile, prop.level, level) }))
    .filter((o) => o.cost <= player.cash);
}

/** Returns how this player has won on ownership, if they have. */
export function ownershipWin(state: GameState, playerId: PlayerId): WinReason | null {
  const completeGroups = (Object.keys(GROUPS) as unknown as GroupId[]).filter((g) => ownsGroup(state, playerId, Number(g) as GroupId));
  if (completeGroups.length >= 3) return 'TRIPLE_CROWN';
  if (SIDES.some((side) => ownsAll(state, playerId, side))) return 'SIDE_SWEEP';
  if (ownsAll(state, playerId, WONDER_TILES)) return 'WONDER_COLLECTOR';
  return null;
}
