import { BOARD, GROUPS, SIDES, WONDER_TILES, isCountry, isProperty, propertyTile } from './data/board.js';
import { ECONOMY } from './data/economy.js';
import { HERO_SKILL, type CharacterId, type Gear } from './data/gear.js';
import { SKILLS, SKILL_OF, WORLD, type SkillId, type WorldEventId } from './data/world.js';
import type { BuildOption, GameState, GroupId, Level, Player, PlayerId, PropertyTile, Reach, TeamId, WinReason } from './types.js';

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

/** The character a player plays as: their hero, or else their seat's explorer. */
export const characterOf = (player: Pick<Player, 'token' | 'gear'>): CharacterId => player.gear?.hero ?? player.token;

export const skillOf = (player: Pick<Player, 'token' | 'gear'>): SkillId => (player.gear?.hero ? HERO_SKILL[player.gear.hero] : SKILL_OF[player.token]);

/** Whether this player's skill applies in this game. */
export const hasSkill = (state: GameState, player: Player, skill: SkillId): boolean => state.config.skills && skillOf(player) === skill;

/** The card and die that count in this game: none of it in a Classic one. */
export const gearOf = (state: GameState, player: Player): Gear => (state.config.skills ? (player.gear ?? {}) : {});

/** Share of the normal building price charged right now (Construction Boom discounts buildings, never land). */
export const buildRate = (state: GameState): number => (worldEvent(state, 'CONSTRUCTION_BOOM') ? WORLD.constructionRate : 1);

/** What this player pays for a tile, as a share of the normal price: of its buildings, or of the whole Wonder. */
export const priceRate = (state: GameState, player: Player, tile: PropertyTile): number =>
  isCountry(tile) ? buildRate(state) * (hasSkill(state, player, 'GRAND_STAGE') ? SKILLS.grandStageBuild : 1) : hasSkill(state, player, 'SEA_TRADE') ? SKILLS.seaTradeWonder : 1;

/** Total price of a property at a level, land included; `rate` scales a country's buildings only, or a Wonder. */
export function levelCost(tile: PropertyTile, level: Level, rate = 1): number {
  if (!isCountry(tile)) return round10(tile.price * rate);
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
  const owner = state.players.find((p) => p.id === prop.owner);
  const toll = owner && hasSkill(state, owner, 'DRAGON_TOLL') ? SKILLS.dragonTollRent : 1;
  if (!isCountry(tile)) {
    const week = worldEvent(state, 'WONDER_WEEK') ? WORLD.wonderRent : 1;
    return round10(ECONOMY.wonderRent[wondersOwned(state, prop.owner)] * 2 ** prop.festival * week * toll);
  }
  const group = ownsGroup(state, prop.owner, tile.group) ? ECONOMY.groupRentMultiplier : 1;
  const season = worldEvent(state, 'TOURIST_SEASON')?.group === tile.group ? WORLD.touristRent : 1;
  return round10(tile.price * ECONOMY.rentRate[prop.level] * group * season * 2 ** prop.festival * toll);
}

/** What it costs to take a tile over, for `buyer` if given: Swift Blade pays less. */
export const takeoverCost = (state: GameState, index: number, buyer?: Player): number =>
  round10(
    investedValue(state, index) *
      (worldEvent(state, 'MARKET_CRASH') ? WORLD.crashTakeover : ECONOMY.takeoverMultiplier) *
      (buyer && hasSkill(state, buyer, 'SWIFT_BLADE') ? SKILLS.swiftBladeTakeover : 1),
  );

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
    .map((level) => ({ level, cost: upgradeCost(tile, prop.level, level, priceRate(state, player, tile)) }))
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

/**
 * The tiles that would win the game for this player (or team) if they got one of them, leaving out those nobody can
 * take from a rival: Wonders and Landmarks.
 */
export function reaches(state: GameState, playerId: PlayerId): Reach[] {
  if (state.winner || sideOf(state, playerId).every((p) => p.bankrupt)) return [];
  const out: Reach[] = [];
  for (const tile of BOARD) {
    if (!isProperty(tile) || heldBySide(state, playerId, tile.index)) continue;
    const prop = state.properties[tile.index];
    if (prop && (!isCountry(tile) || prop.level >= ECONOMY.landmarkLevel)) continue;
    const held = { ...state.properties, [tile.index]: { owner: playerId, level: 0 as Level, festival: 0 } };
    const reason = ownershipWin({ ...state, properties: held }, playerId);
    if (reason) out.push({ tile: tile.index, reason });
  }
  return out;
}

const sameDeed = (a: GameState, b: GameState, i: number): boolean => a.properties[i]?.owner === b.properties[i]?.owner && a.properties[i]?.level === b.properties[i]?.level;

/** A side that has just come within one tile of winning. */
export interface NewReach {
  playerId: PlayerId;
  /** The tiles for the ways to win that have just opened. */
  reaches: Reach[];
}

/** Who has moved one tile from winning, or found another way to win, since `before`. Partners count once. */
export function newReaches(before: GameState, after: GameState): NewReach[] {
  const out: NewReach[] = [];
  // Nothing changed hands or grew, so nobody got closer.
  if (Object.keys({ ...before.properties, ...after.properties }).every((i) => sameDeed(after, before, Number(i)))) return out;
  for (const p of after.players) {
    if (out.some((r) => allied(after, r.playerId, p.id))) continue;
    const old = new Set(reaches(before, p.id).map((r) => r.reason));
    const fresh = reaches(after, p.id).filter((r) => !old.has(r.reason));
    if (fresh.length) out.push({ playerId: p.id, reaches: fresh });
  }
  return out;
}
