import { FORTUNE_TEXT, isCountry, tileAt } from '@dicenasty/engine';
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

export const GROUP_COLOR: Record<GroupId, string> = {
  1: '#c98b5b',
  2: '#ff8f6b',
  3: '#f4b400',
  4: '#8cc152',
  5: '#2bb3a3',
  6: '#4a90e2',
  7: '#a66bd3',
  8: '#e5484d',
};

export const WONDER_COLOR = '#e0a93b';

export const WONDER_ICON: Record<string, string> = {
  pyramids: '🏜️',
  'machu-picchu': '⛰️',
  'great-wall': '🏯',
  moai: '🗿',
};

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
  SIDE_SWEEP: 'Side Sweep: a whole side of the board',
  WONDER_COLLECTOR: 'Wonder Collector: all four Wonders',
  RICHEST: 'Richest after the final round',
};

export const tileName = (index: number): string => tileAt(index).name;

export function tileColor(index: number): string {
  const tile = tileAt(index);
  if (isCountry(tile)) return GROUP_COLOR[tile.group];
  return tile.kind === 'wonder' ? WONDER_COLOR : 'transparent';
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
    case 'BANKRUPT':
      return `${name(event.playerId)} went bankrupt`;
    case 'GAME_OVER':
      return `${name(event.winnerId)} wins!`;
    default:
      return null;
  }
}
