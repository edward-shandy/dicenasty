import type { TokenId } from '../types.js';
import type { SkillId } from './world.js';

/** The four heroes: characters a player can bring instead of the explorer their seat has. */
export type HeroId = 'hana' | 'kai' | 'sari' | 'raka';
export type CharacterId = TokenId | HeroId;
/** Card grades. A character's skill is the same in every grade; only the luck grows. */
export type Grade = 'rare' | 'epic' | 'legend' | 'mythic';
export type DieId = 'ivory' | 'jade' | 'ice' | 'lava' | 'sakura' | 'genesis' | 'star';

/** What a player brings into a match. Missing parts mean the plain explorer and the plain die. */
export interface Gear {
  /** The hero they play as; the seat's explorer still gives them their colour. */
  hero?: HeroId;
  /** Grade of the card they hold for the character they play. */
  grade?: Grade;
  /** Level of that card, 1 to CARD_LEVELS; missing means 1. */
  level?: number;
  die?: DieId;
}

export type CardLuckId = 'ROYAL_PAYDAY' | 'LUCKY_PAW' | 'SLIP_AWAY' | 'MAGMA_ARMOR' | 'PETAL_GUARD' | 'TREASURE_TIDE' | 'ENCORE' | 'ERUPTION';
/** `DIE`: the die's own luck turned a roll into a double. */
export type LuckId = CardLuckId | 'DIE';

export const HERO_IDS: readonly HeroId[] = ['hana', 'kai', 'sari', 'raka'];
export const DIE_IDS: readonly DieId[] = ['ivory', 'jade', 'ice', 'lava', 'sakura', 'genesis', 'star'];
export const GRADES: readonly Grade[] = ['rare', 'epic', 'legend', 'mythic'];

export const HERO_SKILL: Readonly<Record<HeroId, SkillId>> = { hana: 'SWIFT_BLADE', kai: 'SEA_TRADE', sari: 'GRAND_STAGE', raka: 'DRAGON_TOLL' };

/** Each character's luck and its chance at full strength (Legend and Mythic). */
export const LUCK_OF: Readonly<Record<CharacterId, { luck: CardLuckId; chance: number }>> = {
  corgi: { luck: 'ROYAL_PAYDAY', chance: 0.2 },
  cat: { luck: 'LUCKY_PAW', chance: 0.5 },
  penguin: { luck: 'SLIP_AWAY', chance: 0.08 },
  turtle: { luck: 'MAGMA_ARMOR', chance: 0.35 },
  hana: { luck: 'PETAL_GUARD', chance: 0.15 },
  kai: { luck: 'TREASURE_TIDE', chance: 0.2 },
  sari: { luck: 'ENCORE', chance: 0.25 },
  raka: { luck: 'ERUPTION', chance: 0.12 },
};

const GRADE_SHARE: Readonly<Record<Grade, number>> = { rare: 1 / 3, epic: 2 / 3, legend: 1, mythic: 1 };

/** The highest level of a card. */
export const CARD_LEVELS = 10;
/** What all levels together add to a card's luck. Less than the step to the next grade, so a better grade always wins. */
const LEVEL_SHARE = 1 / 3;

/** A card's luck, rounded to a tenth of a percent so the card shows exactly what the engine rolls. */
export function luckChance(character: CharacterId, grade: Grade, level = 1): number {
  const first = Math.round(LUCK_OF[character].chance * GRADE_SHARE[grade] * 100);
  const steps = Math.min(Math.max(level, 1), CARD_LEVELS) - 1;
  return Math.round(first * (1 + (LEVEL_SHARE * steps) / (CARD_LEVELS - 1)) * 10) / 1000;
}

export const LUCK = {
  /** Lucky Paw: added to a Fortune Card. */
  pawBonus: 1_500,
  /** Treasure Tide: found after a roll. */
  tideBonus: 500,
  petalRent: 0.5,
  eruptionRent: 1.5,
} as const;

export const LUCK_TEXT: Readonly<Record<CardLuckId, { title: string; text: string }>> = {
  ROYAL_PAYDAY: { title: 'Royal Payday', text: 'START pays your salary twice.' },
  LUCKY_PAW: { title: 'Lucky Paw', text: `A Fortune Card also pays $${LUCK.pawBonus.toLocaleString('en-US')}.` },
  SLIP_AWAY: { title: 'Slip Away', text: 'You pay no rent.' },
  MAGMA_ARMOR: { title: 'Magma Armor', text: 'A takeover of your country fails.' },
  PETAL_GUARD: { title: 'Petal Guard', text: 'Your rent is cut in half.' },
  TREASURE_TIDE: { title: 'Treasure Tide', text: `You find $${LUCK.tideBonus} after a roll.` },
  ENCORE: { title: 'Encore', text: 'An upgrade is free.' },
  ERUPTION: { title: 'Eruption', text: `You collect rent ×${LUCK.eruptionRent}.` },
};

export interface DieRules {
  name: string;
  /** Chance that a roll without a double becomes one. */
  luck: number;
  /** Added to the chance that a missed ODD / EVEN aim re-rolls. */
  aim?: number;
  /** Share of the normal bail this player pays. */
  bail?: number;
  /** Paid for every double. */
  doubleCash?: number;
  /** Three doubles in a row no longer strand this player. */
  keepsRolling?: boolean;
  ability: { title: string; text: string } | null;
  luckTitle: string;
}

export const DICE: Readonly<Record<DieId, DieRules>> = {
  ivory: { name: 'Ivory', luck: 0, ability: null, luckTitle: '' },
  jade: { name: 'Jade', luck: 0.01, aim: 0.1, ability: { title: 'Steady Hand', text: 'A missed ODD / EVEN aim re-rolls 10% more often.' }, luckTitle: 'Jade Charm' },
  ice: { name: 'Ice', luck: 0.02, bail: 0.5, ability: { title: 'Cool Head', text: 'Bail from Stranded Island is half price.' }, luckTitle: 'Clear Ice' },
  lava: { name: 'Lava', luck: 0.03, doubleCash: 200, ability: { title: 'Hot Streak', text: 'Every double pays $200.' }, luckTitle: 'Spark' },
  sakura: {
    name: 'Sakura Bloom',
    luck: 0.04,
    bail: 0.5,
    doubleCash: 300,
    ability: { title: 'Full Bloom', text: 'Every double pays $300, and bail from Stranded Island is half price.' },
    luckTitle: 'Petal Breeze',
  },
  genesis: {
    name: 'Genesis',
    luck: 0.05,
    doubleCash: 400,
    keepsRolling: true,
    ability: { title: 'Divine Right', text: 'Every double pays $400, and three doubles in a row no longer strand you.' },
    luckTitle: 'Let There Be Light',
  },
  // The game master's own: stronger than anything on sale, on purpose.
  star: {
    name: 'Dynasty Star',
    luck: 0.12,
    aim: 0.25,
    bail: 0,
    doubleCash: 1_000,
    keepsRolling: true,
    ability: { title: 'Supernova', text: 'Every double pays $1,000, and three in a row never strand you. Bail is free, and a missed ODD / EVEN aim re-rolls 25% more often.' },
    luckTitle: 'Star Fall',
  },
};
