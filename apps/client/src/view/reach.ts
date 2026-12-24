import { characterOf, GROUPS, allied, heldBySide, isCountry, newReaches, playerById, reaches, tileAt } from '@dicenasty/engine';
import type { GameState, NewReach, PlayerId, Reach, WinReason } from '@dicenasty/engine';
import { TOKEN_COLOR, WONDER_ICON, tileName } from '../format';
import { el } from './dom';
import { face } from './feelings';
import { FLAG_URL } from './flags';
import { TEAM } from './teams';
import { say } from '../i18n';

/** Short names for the wins that come from owning places. */
export const WIN_NAME: Partial<Record<WinReason, string>> = { TRIPLE_CROWN: say('Triple Crown'), SIDE_SWEEP: say('Side Sweep'), WONDER_COLLECTOR: say('Tourism Monopoly') };

const sideName = (state: GameState, id: PlayerId): string => {
  const { name, team } = playerById(state, id);
  return team === undefined ? name : TEAM[team].name;
};

const listed = (names: string[]): string => (names.length < 2 ? names.join('') : say`${names.slice(0, -1).join(', ')} or ${names.at(-1)}`);

const emblem = (index: number): HTMLElement => {
  const tile = tileAt(index);
  return isCountry(tile) ? el('img', { class: 'pin__flag', src: FLAG_URL[tile.flag], alt: '' }) : el('span', { class: 'pin__icon' }, tile.kind === 'wonder' ? WONDER_ICON[tile.id] : '');
};

/** Everyone still one tile from winning, partners once, with what they are after. */
export function hunters(state: GameState): NewReach[] {
  const out: NewReach[] = [];
  for (const p of state.players) {
    if (out.some((h) => allied(state, h.playerId, p.id))) continue;
    const found = reaches(state, p.id);
    if (found.length) out.push({ playerId: p.id, reaches: found });
  }
  return out;
}

/** Wins that were one tile away before and are not any more, though nobody has won. */
export const spoiled = (before: GameState, after: GameState): NewReach[] => (after.winner ? [] : newReaches(after, before).filter((r) => !playerById(after, r.playerId).bankrupt));

/** What one tile would do for `me` beyond its rent: win it, stop a rival, or finish a set. */
export function stake(state: GameState, me: PlayerId, tile: number): { kind: 'win' | 'stop' | 'set'; text: string } | null {
  const mine = reaches(state, me).find((r) => r.tile === tile);
  if (mine) return { kind: 'win', text: say`This wins you the match: ${WIN_NAME[mine.reason]}!` };
  for (const h of hunters(state)) {
    const theirs = !allied(state, h.playerId, me) && h.reaches.find((r) => r.tile === tile);
    if (theirs) return { kind: 'stop', text: say`Stops ${sideName(state, h.playerId)}'s ${WIN_NAME[theirs.reason]}!` };
  }
  const t = tileAt(tile);
  if (isCountry(t) && GROUPS[t.group].every((i) => i === tile || heldBySide(state, me, i))) return { kind: 'set', text: say('Completes your colour set: rent ×2!') };
  return null;
}

const STAKE_ICON = { win: '👑', stop: '🛑', set: '✨' };

export function stakeStrip(state: GameState, me: PlayerId, tile: number): HTMLElement | null {
  const s = stake(state, me, tile);
  return s && el('p', { class: ['stake', `stake--${s.kind}`] }, el('i', { 'aria-hidden': 'true' }, STAKE_ICON[s.kind]), s.text);
}

/** The alarm when someone is one tile from winning: who, what for, and the places to watch. */
export function reachBanner(state: GameState, { playerId, reaches: found }: NewReach, mine: boolean): HTMLElement {
  const who = sideName(state, playerId);
  const player = playerById(state, playerId);
  // Lead with the way to win that has the most open doors.
  const ways = new Map<WinReason, Reach[]>();
  for (const r of found) ways.set(r.reason, [...(ways.get(r.reason) ?? []), r]);
  const [reason, tiles] = [...ways].sort((a, b) => b[1].length - a[1].length)[0];
  const names = tiles.slice(0, 3).map((r) => tileName(r.tile));
  return el(
    'div',
    { class: ['reach', mine && 'reach--mine'], role: 'status', style: `--pc:${TOKEN_COLOR[player.token]}` },
    el('div', { class: 'reach__tape', 'aria-hidden': 'true' }),
    el('div', { class: 'reach__face', 'aria-hidden': 'true' }, face(characterOf(player), 'laugh')),
    el(
      'div',
      { class: 'reach__text' },
      el('b', { class: 'reach__title' }, say('One step away!')),
      el('span', { class: 'reach__who' }, mine ? say`Get ${listed(names)} and you win` : say`${who} wins with ${listed(names)}`),
      el('span', { class: 'reach__why' }, el('span', { class: 'reach__flags', 'aria-hidden': 'true' }, ...tiles.slice(0, 3).map((r) => emblem(r.tile))), WIN_NAME[reason] ?? ''),
    ),
    el('div', { class: 'reach__tape', 'aria-hidden': 'true' }),
  );
}

/** The mark that stays on a tile while it would win somebody the match. */
export const crownPin = (state: GameState, ids: readonly PlayerId[]): HTMLElement =>
  el(
    'div',
    { class: 'pin pin--crown', style: `--pc:${TOKEN_COLOR[playerById(state, ids[0]).token]}` },
    ...ids.map((id) => el('span', { class: 'pin__face' }, face(characterOf(playerById(state, id))))),
    el('i', { 'aria-hidden': 'true' }, '👑'),
  );
