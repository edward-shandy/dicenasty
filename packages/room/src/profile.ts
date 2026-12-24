import { CARD_LEVELS, DIE_IDS, GRADES, HERO_IDS, SKILL_OF } from '@dicenasty/engine';
import type { CharacterId, DieId, Gear, Grade, HeroId, TokenId } from '@dicenasty/engine';
import { NAME_MAX } from './protocol.js';

/** A name as people type it, without stray spaces and no longer than fits; empty when it isn't one. */
export const cleanName = (raw: unknown): string => (typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim() : '');

/** One card: a character in a grade, such as `corgi-epic`. Heroes only come as Mythic. */
export type CardId = `${CharacterId}-${Grade}`;

export const TOKEN_IDS = Object.keys(SKILL_OF) as TokenId[];
const TOKEN_GRADES = ['rare', 'epic', 'legend'] as const;

/** Every card there is to win. */
export const CARDS: readonly CardId[] = [...TOKEN_IDS.flatMap((t) => TOKEN_GRADES.map((g): CardId => `${t}-${g}`)), ...HERO_IDS.map((h): CardId => `${h}-mythic`)];

export const splitCard = (id: CardId): { character: CharacterId; grade: Grade } => {
  const [character, grade] = id.split('-') as [CharacterId, Grade];
  return { character, grade };
};

/** The game master's own die. It has no price: only the game master's key hands it out, and the shop shows it to nobody else. */
export const GM_DIE = 'star';
export type DieForSale = Exclude<DieId, typeof GM_DIE>;

/** Dice are bought, never drawn. */
export const DIE_PRICE: Readonly<Record<DieForSale, number>> = { ivory: 0, jade: 800, ice: 1_500, lava: 3_000, sakura: 8_000, genesis: 20_000 };

export const PACK = {
  price: 300,
  odds: { rare: 0.75, epic: 0.2, legend: 0.04, mythic: 0.01 } as Readonly<Record<Grade, number>>,
  /** A Mythic comes at the latest in this many packs. */
  mythicWithin: 80,
} as const;

/** What a card you already have turns into, and what the card you want costs. */
export const SHARDS = {
  duplicate: { rare: 5, epic: 20, legend: 100, mythic: 400 } as Readonly<Record<Grade, number>>,
  craft: { rare: 30, epic: 120, legend: 500, mythic: 2_000 } as Readonly<Record<Grade, number>>,
} as const;

/** Coins for the next level of a card, times the level it has. */
export const LEVEL_PRICE: Readonly<Record<Grade, number>> = { rare: 20, epic: 40, legend: 80, mythic: 150 };

export const EARN = {
  onlineWin: 150,
  onlineFinish: 60,
  /** On top, for the first win of the day. */
  firstWin: 100,
  solo: 20,
  /** Matches a day that pay, online and against bots. */
  onlineADay: 10,
  soloADay: 5,
  /** No match against bots is over sooner than this. */
  soloGapMs: 90_000,
} as const;

/** Experience: it only ever grows, and brings coins and packs, never an edge in a match. */
export const EXP = {
  onlineWin: 100,
  onlineFinish: 50,
  soloWin: 30,
  soloFinish: 20,
  /** What level 2 takes, and how much more every level after it does than the one before. */
  first: 100,
  step: 25,
  /** For every new level. */
  levelCoins: 100,
  /** Every so many levels a pack comes free. */
  packEvery: 5,
} as const;

/** The level so much experience makes, how far into it that is, and how long it is. */
export function levelOf(exp = 0): { level: number; into: number; need: number } {
  let level = 1;
  let into = exp;
  let need: number = EXP.first;
  while (into >= need) {
    into -= need;
    need += EXP.step;
    level += 1;
  }
  return { level, into, need };
}

export interface Loadout {
  hero: HeroId | null;
  die: DieId;
  /** The companion they picked, played whenever no hero is; missing until they pick one. */
  card?: CardId;
}

/** Everything kept about a player. No real name, no address: only the recovery code, or a Google account, leads here. */
export interface Profile {
  v: 2;
  /** The nickname they picked; missing until one has reached the server. */
  name?: string;
  /** Missing for who hasn't finished a match since levels came. */
  exp?: number;
  /** Packs from new levels, still to be opened. */
  freePacks?: number;
  coins: number;
  shards: number;
  cards: Partial<Record<CardId, number>>;
  /** Cards above level 1. */
  levels?: Partial<Record<CardId, number>>;
  dice: DieId[];
  loadout: Loadout;
  packs: number;
  /** Packs since the last Mythic. */
  dry: number;
  day: string;
  today: { online: number; solo: number; won: boolean };
  lastSolo: number;
}

/** What a match paid, for the results screen. */
export interface Reward {
  total: number;
  parts: { label: string; coins: number }[];
  /** What the player has now. */
  coins: number;
  /** Set when a daily limit held something back. */
  limit?: 'online' | 'solo';
  /** The experience it brought, and what the new levels in it gave on top of `total`. */
  exp?: { gained: number; now: number; coins: number; packs: number };
}

export interface Pull {
  card: CardId;
  /** Shards for a card they already had; 0 for a new one. */
  shards: number;
}

export type ProfileError = 'poor' | 'owned' | 'unknown' | 'locked' | 'too-soon' | 'top';
export class ProfileRuleError extends Error {
  constructor(readonly code: ProfileError) {
    super(code);
  }
}

export const newProfile = (): Profile => ({
  v: 2,
  coins: 0,
  shards: 0,
  cards: {},
  dice: ['ivory'],
  loadout: { hero: null, die: 'ivory' },
  packs: 0,
  dry: 0,
  day: '',
  today: { online: 0, solo: 0, won: false },
  lastSolo: 0,
});

/** Brings a stored profile up to date. Dynasty Star was on sale before it became the game master's: who bought it has Genesis now, at the same price and strength. */
export function upgradeProfile(p: Omit<Profile, 'v'> & { v: number }): Profile {
  if (p.v >= 2) return p as Profile;
  const swap = (die: DieId): DieId => (die === 'star' ? 'genesis' : die);
  return { ...p, v: 2, dice: p.dice.map(swap), loadout: { ...p.loadout, die: swap(p.loadout.die) } };
}

export const owns = (p: Profile, card: CardId): boolean => (p.cards[card] ?? 0) > 0;

export const cardLevel = (p: Profile, card: CardId): number => p.levels?.[card] ?? 1;

/** What the next level of a card costs; null at the top. */
export function levelPrice(p: Profile, card: CardId): number | null {
  const level = cardLevel(p, card);
  return level < CARD_LEVELS ? LEVEL_PRICE[splitCard(card).grade] * level : null;
}

/** The best grade a player has of an explorer. */
export const bestGrade = (p: Profile, token: TokenId): Grade | undefined => [...TOKEN_GRADES].reverse().find((g) => owns(p, `${token}-${g}`));

const isCompanion = (card: CardId): boolean => (TOKEN_IDS as string[]).includes(splitCard(card).character);

/** The explorer a player plays without a hero: the one they picked, or else the one they have the best card of; Corgi for someone without any. */
export function leadingToken(p: Profile | null): TokenId {
  if (p?.loadout.card) return splitCard(p.loadout.card).character as TokenId;
  const rank = (t: TokenId): number => {
    const grade = p && bestGrade(p, t);
    return grade ? GRADES.indexOf(grade) : -1;
  };
  return TOKEN_IDS.reduce((best, t) => (rank(t) > rank(best) ? t : best), 'corgi');
}

/** The explorer a player wants to sit as; none for someone with a hero, who comes along in any seat, or without a card. */
export function wantedToken(p: Profile): TokenId | undefined {
  const token = leadingToken(p);
  return !p.loadout.hero && bestGrade(p, token) ? token : undefined;
}

/** The card a player plays with, as long as they sit as the explorer they want. */
export function cardInUse(p: Profile): CardId | undefined {
  const token = leadingToken(p);
  const { hero, grade } = gearFor(p, token);
  return grade && `${hero ?? token}-${grade}`;
}

/** What a player brings to a match in the seat of `token`: their hero, the card they picked, or their best one of that explorer. */
export function gearFor(p: Profile, token: TokenId): Gear {
  const { hero, die, card } = p.loadout;
  const picked = card && splitCard(card);
  const grade = hero ? 'mythic' : picked?.character === token ? picked.grade : bestGrade(p, token);
  const level = grade ? cardLevel(p, `${hero ?? token}-${grade}`) : 1;
  return { ...(hero && { hero }), ...(grade && { grade }), ...(level > 1 && { level }), ...(die !== 'ivory' && { die }) };
}

/** The gear for whichever seat the player takes. */
export type SeatGear = Readonly<Record<TokenId, Gear>>;
export const seatGear = (p: Profile): SeatGear => Object.fromEntries(TOKEN_IDS.map((t) => [t, gearFor(p, t)])) as Record<TokenId, Gear>;

/** What a room needs of a profile. */
export interface Luggage {
  gear: SeatGear;
  /** The explorer they would like to be. */
  token?: TokenId;
}
export const luggageOf = (p: Profile): Luggage => ({ gear: seatGear(p), token: wantedToken(p) });

// The functions below change the profile they get and throw a ProfileRuleError when the rules don't allow it.

function pay(p: Profile, coins: number): void {
  if (p.coins < coins) throw new ProfileRuleError('poor');
  p.coins -= coins;
}

export function buyDie(p: Profile, die: DieId): void {
  if (!DIE_IDS.includes(die) || die === GM_DIE) throw new ProfileRuleError('unknown');
  if (p.dice.includes(die)) throw new ProfileRuleError('owned');
  pay(p, DIE_PRICE[die]);
  p.dice.push(die);
}

/** Opens a pack, a free one first; `random` gives 0..1. */
export function openPack(p: Profile, random: () => number): Pull {
  if (p.freePacks) p.freePacks -= 1;
  else pay(p, PACK.price);
  const grade = p.dry >= PACK.mythicWithin - 1 ? 'mythic' : drawGrade(random());
  const pool = CARDS.filter((c) => splitCard(c).grade === grade);
  const card = pool[Math.floor(random() * pool.length)];
  p.packs += 1;
  p.dry = grade === 'mythic' ? 0 : p.dry + 1;
  const shards = owns(p, card) ? SHARDS.duplicate[grade] : 0;
  p.shards += shards;
  p.cards[card] = (p.cards[card] ?? 0) + 1;
  return { card, shards };
}

function drawGrade(x: number): Grade {
  const { mythic, legend, epic } = PACK.odds;
  if (x < mythic) return 'mythic';
  if (x < mythic + legend) return 'legend';
  return x < mythic + legend + epic ? 'epic' : 'rare';
}

/** Trades shards for the card a player wants. */
export function craft(p: Profile, card: CardId): void {
  if (!CARDS.includes(card)) throw new ProfileRuleError('unknown');
  if (owns(p, card)) throw new ProfileRuleError('owned');
  const cost = SHARDS.craft[splitCard(card).grade];
  if (p.shards < cost) throw new ProfileRuleError('poor');
  p.shards -= cost;
  p.cards[card] = 1;
}

/** Buys the next level of a card. */
export function levelUp(p: Profile, card: CardId): void {
  if (!CARDS.includes(card)) throw new ProfileRuleError('unknown');
  if (!owns(p, card)) throw new ProfileRuleError('locked');
  const price = levelPrice(p, card);
  if (price === null) throw new ProfileRuleError('top');
  pay(p, price);
  p.levels = { ...p.levels, [card]: cardLevel(p, card) + 1 };
}

/** What to put on to play with a card. */
export const loadoutFor = (card: CardId): Partial<Loadout> => (isCompanion(card) ? { card } : { hero: splitCard(card).character as HeroId });

/** Changes what a player plays with. Picking a companion puts the hero away. */
export function equip(p: Profile, { hero, die, card }: Partial<Loadout>): void {
  if (hero !== undefined && hero !== null && (!HERO_IDS.includes(hero) || !owns(p, `${hero}-mythic`))) throw new ProfileRuleError('locked');
  if (die !== undefined && !p.dice.includes(die)) throw new ProfileRuleError('locked');
  if (card !== undefined && (!CARDS.includes(card) || !isCompanion(card) || !owns(p, card))) throw new ProfileRuleError('locked');
  if (hero !== undefined) p.loadout.hero = hero;
  if (card !== undefined) Object.assign(p.loadout, { card, hero: null });
  if (die !== undefined) p.loadout.die = die;
}

/** The daily limits start afresh at midnight UTC. */
function newDay(p: Profile, now: number): void {
  const day = new Date(now).toISOString().slice(0, 10);
  if (p.day === day) return;
  p.day = day;
  p.today = { online: 0, solo: 0, won: false };
}

function credit(p: Profile, parts: Reward['parts'], gained: number, limit?: Reward['limit']): Reward {
  const total = parts.reduce((sum, x) => sum + x.coins, 0);
  p.coins += total;
  const exp = gained ? learn(p, gained) : undefined;
  return { total, parts, coins: p.coins, ...(limit && { limit }), ...(exp && { exp }) };
}

/** Adds experience and hands out what the levels it reaches bring. */
function learn(p: Profile, gained: number): NonNullable<Reward['exp']> {
  const from = levelOf(p.exp).level;
  p.exp = (p.exp ?? 0) + gained;
  const to = levelOf(p.exp).level;
  const coins = (to - from) * EXP.levelCoins;
  const packs = Math.floor(to / EXP.packEvery) - Math.floor(from / EXP.packEvery);
  p.coins += coins;
  if (packs) p.freePacks = (p.freePacks ?? 0) + packs;
  return { gained, now: p.exp, coins, packs };
}

function firstWin(p: Profile, won: boolean): Reward['parts'] {
  if (!won || p.today.won) return [];
  p.today.won = true;
  return [{ label: 'First win of the day', coins: EARN.firstWin }];
}

/** Pays for an online match against at least one other person. Experience has no daily limit here. */
export function rewardOnline(p: Profile, won: boolean, now: number): Reward {
  newDay(p, now);
  const exp = won ? EXP.onlineWin : EXP.onlineFinish;
  if (p.today.online >= EARN.onlineADay) return credit(p, [], exp, 'online');
  p.today.online += 1;
  return credit(p, [won ? { label: 'Online win', coins: EARN.onlineWin } : { label: 'Online match', coins: EARN.onlineFinish }, ...firstWin(p, won)], exp);
}

/** Pays for a match against bots. */
export function rewardSolo(p: Profile, won: boolean, now: number): Reward {
  newDay(p, now);
  if (now - p.lastSolo < EARN.soloGapMs) throw new ProfileRuleError('too-soon');
  if (p.today.solo >= EARN.soloADay) return credit(p, [], 0, 'solo');
  p.lastSolo = now;
  p.today.solo += 1;
  return credit(p, [{ label: 'Match against bots', coins: EARN.solo }, ...firstWin(p, won)], won ? EXP.soloWin : EXP.soloFinish);
}

/** The most coins the game master can hand out at once. */
export const GIFT_MAX = 1_000_000;

/** Coins from the game master. The server checks the key before it calls this. */
export function giveCoins(p: Profile, coins: unknown): void {
  if (typeof coins !== 'number' || !Number.isInteger(coins) || coins < 1 || coins > GIFT_MAX) throw new ProfileRuleError('unknown');
  p.coins += coins;
}

/** The game master's die, ready to throw. The server checks the key before it calls this. */
export function giveGmDie(p: Profile): void {
  if (!p.dice.includes(GM_DIE)) p.dice.push(GM_DIE);
  p.loadout.die = GM_DIE;
}

// ---------------------------------------------------------------- the recovery code

/** Sixteen letters and digits without look-alikes, in groups of four: the only key to a profile. */
const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const PROFILE_CODE = /^[A-HJKMNP-Z2-9]{16}$/;

export function newProfileCode(randomInt: (below: number) => number): string {
  return Array.from({ length: 16 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');
}

/** What people type or paste, without its dashes and spaces; null when it can't be a code. */
export function readProfileCode(raw: unknown): string | null {
  const code = typeof raw === 'string' ? raw.toUpperCase().replace(/[\s-]/g, '') : '';
  return PROFILE_CODE.test(code) ? code : null;
}

export const showProfileCode = (code: string): string => code.match(/.{4}/g)!.join('-');

/** What the page asks of the server about its profile. `code` is missing only for `create`. */
export type ProfileOp = 'create' | 'load' | 'die' | 'pack' | 'craft' | 'level' | 'equip' | 'solo' | 'name';
export interface ProfileRequest {
  code?: string;
  die?: DieId;
  card?: CardId;
  loadout?: Partial<Loadout>;
  won?: boolean;
  name?: string;
}
export interface ProfileReply {
  profile: Profile;
  code?: string;
  /** Whether a Google account leads here too. */
  linked?: boolean;
  pull?: Pull;
  reward?: Reward;
}

export const PROFILE_OPS: readonly ProfileOp[] = ['create', 'load', 'die', 'pack', 'craft', 'level', 'equip', 'solo', 'name'];

/** Runs one request on a profile and says what came of it. */
export function runProfile(p: Profile, op: ProfileOp, req: ProfileRequest, random: () => number, now: number): Omit<ProfileReply, 'profile' | 'code' | 'linked'> {
  switch (op) {
    case 'die':
      buyDie(p, req.die as DieId);
      return {};
    case 'pack':
      return { pull: openPack(p, random) };
    case 'craft':
      craft(p, req.card as CardId);
      return {};
    case 'level':
      levelUp(p, req.card as CardId);
      return {};
    case 'equip':
      equip(p, req.loadout ?? {});
      return {};
    case 'solo':
      return { reward: rewardSolo(p, req.won === true, now) };
    case 'name':
      p.name = cleanName(req.name);
      return {};
    default:
      return {};
  }
}

