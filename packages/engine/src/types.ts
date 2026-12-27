import type { FortuneCardId } from './data/fortune.js';
import type { DieId, Gear, LuckId } from './data/gear.js';
import type { ActiveWorldEvent, SkillId, WorldEventId } from './data/world.js';

export type PlayerId = string;
export type TokenId = 'corgi' | 'cat' | 'penguin' | 'turtle';
export type GroupId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
/** 0 Land, 1 House, 2 Villa, 3 Hotel, 4 Landmark. */
export type Level = 0 | 1 | 2 | 3 | 4;
export type Parity = 'even' | 'odd';

export interface SpecialTile {
  index: number;
  kind: 'start' | 'island' | 'festival' | 'jet' | 'fortune' | 'tax';
  name: string;
}

export interface CountryTile {
  index: number;
  kind: 'country';
  id: string;
  name: string;
  group: GroupId;
  price: number;
  /** ISO 3166-1 alpha-2 code, used for SVG flags. */
  flag: string;
}

export interface WonderTile {
  index: number;
  kind: 'wonder';
  id: string;
  name: string;
  price: number;
}

export type PropertyTile = CountryTile | WonderTile;
export type Tile = SpecialTile | PropertyTile;

export interface Property {
  owner: PlayerId;
  level: Level;
  /** Grand Festival stacks; rent is multiplied by 2^festival. */
  festival: number;
}

/** 2v2: team 0 plays seats 1 and 3, team 1 seats 2 and 4, so the teams take turns. */
export type TeamId = 0 | 1;

export interface Player {
  id: PlayerId;
  name: string;
  token: TokenId;
  cash: number;
  position: number;
  strandedTurns: number;
  jetPending: boolean;
  shields: number;
  /** Travel Insurance cards held; each waives one rent. */
  insurance: number;
  /** Times this player has passed START; unlocks higher building levels. */
  laps: number;
  bankrupt: boolean;
  /** The card and die they brought. Missing for bots and in games saved before cards existed. */
  gear?: Gear;
  /** 2v2 only: the team this player belongs to. */
  team?: TeamId;
  /** 2v2 only: the partner has already bailed this player out. */
  lifelineUsed?: boolean;
}

export interface Roll {
  dice: [number, number];
  total: number;
  doubles: boolean;
  aim?: Parity;
}

export interface BuildOption {
  level: Level;
  cost: number;
}

export type PendingDecision =
  | { type: 'ROLL'; playerId: PlayerId }
  | { type: 'STRANDED'; playerId: PlayerId; turnsLeft: number; bail: number; canPayBail: boolean }
  | { type: 'JET'; playerId: PlayerId; tiles: number[] }
  | { type: 'BUY'; playerId: PlayerId; tile: number; options: BuildOption[] }
  | { type: 'UPGRADE'; playerId: PlayerId; tile: number; options: BuildOption[] }
  | { type: 'TAKEOVER'; playerId: PlayerId; tile: number; cost: number; ownerId: PlayerId }
  | { type: 'FESTIVAL'; playerId: PlayerId; tiles: number[] }
  | { type: 'FREE_UPGRADE'; playerId: PlayerId; tiles: number[] }
  | { type: 'DEAL'; playerId: PlayerId; tiles: number[] }
  | { type: 'TYPHOON'; playerId: PlayerId; tiles: number[] };

export type DecisionType = PendingDecision['type'];

export type Action =
  | { type: 'ROLL'; playerId: PlayerId; aim?: Parity }
  | { type: 'PAY_BAIL'; playerId: PlayerId }
  | { type: 'BUY'; playerId: PlayerId; level: Level }
  | { type: 'BUILD'; playerId: PlayerId; level: Level }
  | { type: 'TAKEOVER'; playerId: PlayerId }
  | { type: 'PICK_TILE'; playerId: PlayerId; tile: number }
  | { type: 'PASS'; playerId: PlayerId };

export type WinReason = 'LAST_STANDING' | 'TRIPLE_CROWN' | 'SIDE_SWEEP' | 'WONDER_COLLECTOR' | 'RICHEST';

/** One tile away from winning on ownership: how, and which tile would do it. */
export interface Reach {
  tile: number;
  reason: WinReason;
}

export type MoveVia = 'roll' | 'jet' | 'card' | 'triple-doubles';

export type GameEvent =
  | { type: 'TURN_STARTED'; playerId: PlayerId; round: number }
  | { type: 'ROLLED'; playerId: PlayerId; roll: Roll }
  | { type: 'MOVED'; playerId: PlayerId; from: number; to: number; via: MoveVia; passedStart: boolean }
  | { type: 'SALARY'; playerId: PlayerId; amount: number }
  | { type: 'BOUGHT'; playerId: PlayerId; tile: number; level: Level; cost: number }
  | { type: 'BUILT'; playerId: PlayerId; tile: number; from: Level; to: Level; cost: number }
  /** The owner gets all of `amount`; `covered` is the part the bank added because the visitor went bankrupt. */
  | { type: 'RENT_PAID'; playerId: PlayerId; ownerId: PlayerId; tile: number; amount: number; covered?: number }
  | { type: 'TAKEOVER'; playerId: PlayerId; fromId: PlayerId; tile: number; cost: number }
  | { type: 'TAKEOVER_BLOCKED'; playerId: PlayerId; ownerId: PlayerId; tile: number }
  | { type: 'FESTIVAL'; playerId: PlayerId; tile: number; multiplier: number }
  | { type: 'FORTUNE'; playerId: PlayerId; card: FortuneCardId }
  | { type: 'CASH'; playerId: PlayerId; amount: number; reason: 'TAX_REFUND' | 'DONATION' }
  | { type: 'DEAL'; playerId: PlayerId; fromId: PlayerId; tile: number; cost: number }
  | { type: 'DEMOLISHED'; playerId: PlayerId; ownerId: PlayerId; tile: number; from: Level; to: Level }
  | { type: 'GIFT'; playerId: PlayerId; fromId: PlayerId; amount: number; covered?: number }
  | { type: 'INSURANCE_GAINED'; playerId: PlayerId; insurance: number }
  | { type: 'RENT_WAIVED'; playerId: PlayerId; ownerId: PlayerId; tile: number; amount: number }
  | { type: 'SKILL'; playerId: PlayerId; skill: SkillId; amount: number }
  /** A card's or die's luck struck; `amount` is the money it made or saved, 0 when it isn't about money. */
  | { type: 'LUCK'; playerId: PlayerId; luck: LuckId; amount: number }
  /** The die paid for a double. */
  | { type: 'DIE_BONUS'; playerId: PlayerId; die: DieId; amount: number }
  | { type: 'WORLD_EVENT'; event: ActiveWorldEvent }
  | { type: 'WORLD_EVENT_ENDED'; event: WorldEventId }
  | { type: 'SHIELD_GAINED'; playerId: PlayerId; shields: number }
  | { type: 'TAX_PAID'; playerId: PlayerId; amount: number }
  | { type: 'STRANDED'; playerId: PlayerId; turns: number }
  | { type: 'STILL_STRANDED'; playerId: PlayerId; turnsLeft: number }
  /** 2v2: a stop at the partner's place costs nothing. */
  | { type: 'FREE_STAY'; playerId: PlayerId; ownerId: PlayerId; tile: number }
  /** 2v2: the partner paid what this player was short, once a match. */
  | { type: 'LIFELINE'; playerId: PlayerId; partnerId: PlayerId; amount: number }
  | { type: 'ESCAPED'; playerId: PlayerId; how: 'doubles' | 'bail' }
  | { type: 'JET_READY'; playerId: PlayerId }
  | { type: 'SOLD'; playerId: PlayerId; tile: number; amount: number }
  /** A rent or gift that nothing could cover: whoever it was owed to gets the debtor's places as they stand. */
  | { type: 'INHERITED'; playerId: PlayerId; fromId: PlayerId; tiles: number[] }
  | { type: 'BANKRUPT'; playerId: PlayerId; creditorId: PlayerId | null }
  | { type: 'GAME_OVER'; winnerId: PlayerId; reason: WinReason };

export interface GameConfig {
  maxRounds: number;
  startingCash: number;
  /** Every ability: skills, card luck and dice powers. Off is a Classic game. */
  skills: boolean;
  /** World events drawn every few rounds. */
  events: boolean;
  /** 2v2: partners share sets, Wonders and the win. Needs four players. */
  teams: boolean;
}

export interface GameState {
  seed: number;
  /** Current mulberry32 state; the only source of randomness. */
  rng: number;
  config: GameConfig;
  players: Player[];
  current: number;
  round: number;
  /** Keyed by tile index. */
  properties: Record<number, Property>;
  fortune: { deck: FortuneCardId[]; next: number };
  /** World events: the deck is shuffled on the first draw. */
  world: { deck: WorldEventId[]; next: number; active: ActiveWorldEvent | null };
  turn: { doubles: number; extraRoll: boolean };
  /** What the current player must decide next; null only when the game is over. */
  pending: PendingDecision | null;
  winner: { playerId: PlayerId; reason: WinReason; team?: TeamId } | null;
  /** Events produced by the last action, for animations and logs. */
  events: GameEvent[];
}
