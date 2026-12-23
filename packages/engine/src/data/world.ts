import type { GroupId, TokenId } from '../types.js';

export type WorldEventId = 'TOURIST_SEASON' | 'GOLD_RUSH' | 'CONSTRUCTION_BOOM' | 'MARKET_CRASH' | 'WONDER_WEEK';

/** World events: one is drawn on these rounds and lasts `WORLD.length` rounds. */
export const WORLD = {
  firstRound: 3,
  every: 5,
  length: 3,
  touristRent: 2,
  goldRushSalary: 2,
  constructionRate: 0.6,
  crashTakeover: 1,
  wonderRent: 2,
} as const;

export const WORLD_DECK: readonly WorldEventId[] = ['TOURIST_SEASON', 'GOLD_RUSH', 'CONSTRUCTION_BOOM', 'MARKET_CRASH', 'WONDER_WEEK'];

export interface ActiveWorldEvent {
  id: WorldEventId;
  /** Last round the event is in force. */
  until: number;
  /** Tourist Season: the colour group whose rent doubles. */
  group?: GroupId;
}

export const WORLD_TEXT: Readonly<Record<WorldEventId, { title: string; text: string }>> = {
  TOURIST_SEASON: { title: 'Tourist Season', text: 'Rent doubles in one colour group.' },
  GOLD_RUSH: { title: 'Gold Rush', text: 'Passing START pays double salary.' },
  CONSTRUCTION_BOOM: { title: 'Construction Boom', text: 'Buildings cost 40% less (land price unchanged).' },
  MARKET_CRASH: { title: 'Market Crash', text: 'Takeovers cost what the owner invested, with no 1.5× markup.' },
  WONDER_WEEK: { title: 'Wonder Week', text: 'Wonder rent doubles.' },
};

export type SkillId = 'HOMECOMING' | 'SHARP_EYE' | 'ICEBREAKER' | 'THICK_SHELL' | 'SWIFT_BLADE' | 'SEA_TRADE' | 'GRAND_STAGE' | 'DRAGON_TOLL';

/** Explorer skills: each token's passive perk when the game has skills on. */
export const SKILL_OF: Readonly<Record<TokenId, SkillId>> = {
  corgi: 'HOMECOMING',
  cat: 'SHARP_EYE',
  penguin: 'ICEBREAKER',
  turtle: 'THICK_SHELL',
};

export const SKILLS = {
  homecomingBonus: 600,
  /** Chance that Sharp Eye re-rolls a missed aim (everyone else: ECONOMY.gaugeRerollChance). */
  sharpEyeReroll: 0.75,
  icebreakerTurns: 1,
  icebreakerBail: 0,
  thickShellRent: 0.9,
  swiftBladeTakeover: 0.85,
  seaTradeWonder: 0.6,
  grandStageBuild: 0.88,
  dragonTollRent: 1.06,
} as const;

export const SKILL_TEXT: Readonly<Record<SkillId, { title: string; text: string }>> = {
  HOMECOMING: { title: 'Homecoming', text: `+$${SKILLS.homecomingBonus} every time you pass START.` },
  SHARP_EYE: { title: 'Sharp Eye', text: 'A missed ODD / EVEN aim re-rolls 75% of the time instead of 50%.' },
  ICEBREAKER: { title: 'Icebreaker', text: 'Never pays Tax. Stranded for 1 turn instead of 3, and bail is free.' },
  THICK_SHELL: { title: 'Thick Shell', text: `Pays ${Math.round((1 - SKILLS.thickShellRent) * 100)}% less rent.` },
  SWIFT_BLADE: { title: 'Swift Blade', text: `Takeovers cost ${Math.round((1 - SKILLS.swiftBladeTakeover) * 100)}% less.` },
  SEA_TRADE: { title: 'Sea Trade', text: `Wonders cost ${Math.round((1 - SKILLS.seaTradeWonder) * 100)}% less.` },
  GRAND_STAGE: { title: 'Grand Stage', text: `Buildings cost ${Math.round((1 - SKILLS.grandStageBuild) * 100)}% less.` },
  DRAGON_TOLL: { title: 'Dragon Toll', text: `Collects ${Math.round((SKILLS.dragonTollRent - 1) * 100)}% more rent.` },
};
