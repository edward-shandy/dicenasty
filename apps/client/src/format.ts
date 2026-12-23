import { DICE, FORTUNE_TEXT, GROUPS, LUCK, LUCK_TEXT, SKILL_TEXT, WORLD_TEXT, isCountry, tileAt } from '@dicenasty/engine';
import type { ActiveWorldEvent, SkillId, WorldEventId } from '@dicenasty/engine';
import type { GameEvent, GameState, GroupId, Level, PlayerId, TokenId, WinReason } from '@dicenasty/engine';

export const money = (n: number): string => `$${Math.round(n).toLocaleString('en-US')}`;

export const TOKEN_EMOJI: Record<TokenId, string> = {
  corgi: '🐶',
  cat: '🐱',
  penguin: '🐧',
  turtle: '🐢',
};

export const TOKEN_COLOR: Record<TokenId, string> = {
  corgi: '#f08a24',
  cat: '#8b5cd6',
  penguin: '#2f7de1',
  turtle: '#2fae66',
};

/** Saturated, clearly different colours so each group reads at a glance on the cream cards. */
export const GROUP_COLOR: Record<GroupId, string> = {
  1: '#9c4a1a',
  2: '#00a8f0',
  3: '#e6007e',
  4: '#ff7a00',
  5: '#e3001b',
  6: '#f5c000',
  7: '#12a33a',
  8: '#1d3fd8',
};

/** Each Wonder has its own colour, distinct from the groups and from the other Wonders. */
export const WONDER_COLOR: Record<string, string> = {
  pyramids: '#d4a017',
  'machu-picchu': '#8e44ad',
  'great-wall': '#00a389',
  moai: '#4b5a73',
};

/** Background tint of special tiles' cards; countries stay cream. */
export const CARD_TINT: Record<string, string> = {
  island: '#ffe3a6',
  festival: '#ffd3e6',
  jet: '#cfe7ff',
  fortune: '#eadfff',
  tax: '#dfe7ee',
};

export const WONDER_ICON: Record<string, string> = {
  pyramids: '🏜️',
  'machu-picchu': '⛰️',
  'great-wall': '🏯',
  moai: '🗿',
};

/** What owning 1 to 4 Wonders is called; every monument grows with the number. */
export const TOURISM_NAME = ['', 'Tourist Spot', 'Famous Sight', 'World Icon', 'Tourism Monopoly'] as const;

export const CORNER_ICON: Record<string, string> = {
  start: '➜',
  island: '🏝️',
  festival: '🎉',
  jet: '✈️',
  fortune: '🎴',
  tax: '💰',
};

export const LEVEL_NAME: Record<Level, string> = { 0: 'Land', 1: 'House', 2: 'Villa', 3: 'Hotel', 4: 'Landmark' };
export const LEVEL_ICON: Record<Level, string> = { 0: '🚩', 1: '🏠', 2: '🏡', 3: '🏨', 4: '🏛️' };
/** Short marker drawn on a tile for each level. */
export const LEVEL_MARK: Record<Level, string> = { 0: '', 1: '▲', 2: '▲▲', 3: '▲▲▲', 4: '★' };

export const WIN_TEXT: Record<WinReason, string> = {
  LAST_STANDING: 'Last tycoon standing',
  TRIPLE_CROWN: 'Triple Crown: three full colour groups',
  SIDE_SWEEP: 'Side Sweep: every country on one side',
  WONDER_COLLECTOR: 'Tourism Monopoly: all four Wonders',
  RICHEST: 'Richest after the final round',
};

export const tileName = (index: number): string => tileAt(index).name;

export function tileColor(index: number): string {
  const tile = tileAt(index);
  if (isCountry(tile)) return GROUP_COLOR[tile.group];
  return tile.kind === 'wonder' ? WONDER_COLOR[tile.id] : 'transparent';
}

/** One readable log line per event, or null for events not worth a line. */
export function describe(event: GameEvent, state: GameState): string | null {
  const name = (id: PlayerId) => state.players.find((p) => p.id === id)?.name ?? id;
  switch (event.type) {
    case 'ROLLED': {
      const r = event.roll;
      return `${name(event.playerId)} rolled ${r.dice[0]} + ${r.dice[1]}${r.doubles ? ' (doubles!)' : ''}`;
    }
    case 'SALARY':
      return `${name(event.playerId)} collected ${money(event.amount)} salary`;
    case 'BOUGHT':
      return `${name(event.playerId)} bought ${tileName(event.tile)}${event.level > 0 ? ` with a ${LEVEL_NAME[event.level]}` : ''} for ${money(event.cost)}`;
    case 'BUILT':
      return `${name(event.playerId)} built a ${LEVEL_NAME[event.to]} in ${tileName(event.tile)}${event.cost ? ` for ${money(event.cost)}` : ' for free'}`;
    case 'RENT_PAID':
      return `${name(event.playerId)} paid ${money(event.amount)} rent to ${name(event.ownerId)}`;
    case 'FREE_STAY':
      return `${name(event.playerId)} stayed at ${name(event.ownerId)}'s place in ${tileName(event.tile)} for free`;
    case 'LIFELINE':
      return `${name(event.partnerId)} covered ${money(event.amount)} for ${name(event.playerId)}`;
    case 'TAKEOVER':
      return `${name(event.playerId)} took over ${tileName(event.tile)} from ${name(event.fromId)} for ${money(event.cost)}`;
    case 'TAKEOVER_BLOCKED':
      return `${name(event.ownerId)}'s shield blocked the takeover of ${tileName(event.tile)}`;
    case 'FESTIVAL':
      return `Grand Festival in ${tileName(event.tile)}: rent ×${event.multiplier}`;
    case 'FORTUNE':
      return `${name(event.playerId)} drew ${FORTUNE_TEXT[event.card].title}`;
    case 'CASH':
      return event.amount >= 0 ? `${name(event.playerId)} got ${money(event.amount)}` : `${name(event.playerId)} donated ${money(-event.amount)}`;
    case 'SHIELD_GAINED':
      return `${name(event.playerId)} now has ${event.shields} shield${event.shields > 1 ? 's' : ''}`;
    case 'TAX_PAID':
      return `${name(event.playerId)} paid ${money(event.amount)} tax`;
    case 'STRANDED':
      return `${name(event.playerId)} is stranded for up to ${event.turns} turns`;
    case 'STILL_STRANDED':
      return `${name(event.playerId)} is still stranded (${event.turnsLeft} left)`;
    case 'ESCAPED':
      return `${name(event.playerId)} left the island${event.how === 'bail' ? ' by paying bail' : ' with doubles'}`;
    case 'JET_READY':
      return `${name(event.playerId)} can fly anywhere next turn`;
    case 'SOLD':
      return `${name(event.playerId)} sold ${tileName(event.tile)} for ${money(event.amount)}`;
    case 'INHERITED':
      return `${name(event.playerId)} got ${event.tiles.length === 1 ? tileName(event.tiles[0]) : `all ${event.tiles.length} places`} from ${name(event.fromId)}`;
    case 'BANKRUPT':
      return `${name(event.playerId)} went bankrupt`;
    case 'GAME_OVER':
      return `${name(event.winnerId)} wins!`;
    case 'DEAL':
      return `${name(event.playerId)} bought ${tileName(event.tile)} from ${name(event.fromId)} in a Trade Deal for ${money(event.cost)}`;
    case 'DEMOLISHED':
      return `A typhoon knocked ${tileName(event.tile)} down to a ${LEVEL_NAME[event.to]}`;
    case 'GIFT':
      return `${name(event.fromId)} gave ${name(event.playerId)} ${money(event.amount)}`;
    case 'INSURANCE_GAINED':
      return `${name(event.playerId)} is insured for the next rent`;
    case 'RENT_WAIVED':
      return `Insurance covered ${name(event.playerId)}'s ${money(event.amount)} rent`;
    case 'SKILL':
      return `${name(event.playerId)}'s ${SKILL_TEXT[event.skill].title} saved ${money(event.amount)}`;
    case 'LUCK':
      return `🍀 ${name(event.playerId)}: ${event.luck === 'DIE' ? 'lucky die' : LUCK_TEXT[event.luck].title}. ${luckEffect(event)}`;
    case 'DIE_BONUS':
      return `${name(event.playerId)}'s ${DICE[event.die].ability?.title ?? DICE[event.die].name} paid ${money(event.amount)}`;
    case 'WORLD_EVENT':
      return `World event: ${worldTitle(event.event)}`;
    case 'WORLD_EVENT_ENDED':
      return `${WORLD_TEXT[event.event].title} is over`;
    default:
      return null;
  }
}

/** What a stroke of luck did, in a few words. */
export function luckEffect({ luck, amount }: Extract<GameEvent, { type: 'LUCK' }>): string {
  switch (luck) {
    case 'ROYAL_PAYDAY':
      return `Salary ×2 · +${money(amount)}`;
    case 'LUCKY_PAW':
    case 'TREASURE_TIDE':
      return `+${money(amount)}`;
    case 'SLIP_AWAY':
      return `No rent · saved ${money(amount)}`;
    case 'MAGMA_ARMOR':
      return 'The takeover fails';
    case 'PETAL_GUARD':
      return `Rent halved · saved ${money(amount)}`;
    case 'ENCORE':
      return `Free upgrade · saved ${money(amount)}`;
    case 'ERUPTION':
      return `Rent ×${LUCK.eruptionRent} · +${money(amount)}`;
    case 'DIE':
      return 'The roll turns into a double';
  }
}

/** The countries in a colour group, e.g. "Brazil & Argentina". */
export const groupNames = (group: GroupId): string => GROUPS[group].map((i) => tileAt(i).name).join(' & ');

export const WORLD_ICON: Record<WorldEventId, string> = {
  TOURIST_SEASON: '🏖️',
  GOLD_RUSH: '💰',
  CONSTRUCTION_BOOM: '🏗️',
  MARKET_CRASH: '📉',
  WONDER_WEEK: '🗿',
};

export const SKILL_ICON: Record<SkillId, string> = {
  HOMECOMING: '🏡',
  SHARP_EYE: '🎯',
  ICEBREAKER: '🧊',
  THICK_SHELL: '🛡️',
  SWIFT_BLADE: '🗡️',
  SEA_TRADE: '⚓',
  GRAND_STAGE: '🎭',
  DRAGON_TOLL: '🐉',
};

export const worldTitle = (e: ActiveWorldEvent): string => `${WORLD_TEXT[e.id].title}${e.group ? ` in ${groupNames(e.group)}` : ''}`;

const WORLD_SHORT: Record<WorldEventId, string> = {
  TOURIST_SEASON: 'Rent ×2',
  GOLD_RUSH: 'Salary ×2',
  CONSTRUCTION_BOOM: 'Buildings −40%',
  MARKET_CRASH: 'Takeovers at cost',
  WONDER_WEEK: 'Wonder rent ×2',
};

/** Rounds an event still has, counting the current one. */
export const roundsLeft = (e: ActiveWorldEvent, round: number): string => {
  const left = e.until - round + 1;
  return `${left} round${left === 1 ? '' : 's'} left`;
};

/** Short line for the HUD banner, e.g. "Tourist Season · Rent ×2 in Brazil & Argentina · 2 rounds left". */
export function worldLine(e: ActiveWorldEvent, round: number): string {
  const what = e.id === 'TOURIST_SEASON' && e.group ? `${WORLD_SHORT[e.id]} in ${groupNames(e.group)}` : WORLD_SHORT[e.id];
  return `${WORLD_TEXT[e.id].title} · ${what} · ${roundsLeft(e, round)}`;
}
