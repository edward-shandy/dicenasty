import { ECONOMY, GROUPS, allied, isCountry, isProperty, levelCost, ownsGroup, playerById, priceRate, rentFor, tileAt } from '@dicenasty/engine';
import type { GameState, GroupId, PlayerId } from '@dicenasty/engine';
import { CORNER_ICON, GROUP_COLOR, WONDER_ICON, money, tileName } from '../format';
import { el } from './dom';
import { TEAM } from './teams';
import { FLAG_URL } from './flags';
import { say } from '../i18n';

/** What waits on a tile for whoever is about to land there. */
export interface Landing {
  text: string;
  tone: 'free' | 'mine' | 'rent' | 'special';
}

/** Reads the board as it was before the roll, so the marker never gives away what happens after landing. */
export function landingOn(before: GameState, playerId: PlayerId, index: number): Landing {
  const tile = tileAt(index);
  if (!isProperty(tile)) return { text: '', tone: 'special' };
  const prop = before.properties[index];
  if (!prop) return { text: say`For sale ${money(levelCost(tile, 0, priceRate(before, playerById(before, playerId), tile)))}`, tone: 'free' };
  if (prop.owner === playerId) return { text: say('Yours'), tone: 'mine' };
  if (allied(before, prop.owner, playerId)) return { text: say`${playerById(before, prop.owner).name}'s place, no rent`, tone: 'mine' };
  return { text: say`Rent ${money(rentFor(before, index))}`, tone: 'rent' };
}

export interface ColourSet {
  group: GroupId;
  tiles: readonly number[];
}

/** The colour set this tile has just completed for its new owner, or null. */
export function setCompleted(before: GameState, after: GameState, index: number): ColourSet | null {
  const tile = tileAt(index);
  const owner = after.properties[index]?.owner;
  if (!isCountry(tile) || !owner) return null;
  if (!ownsGroup(after, owner, tile.group) || ownsGroup(before, owner, tile.group)) return null;
  return { group: tile.group, tiles: GROUPS[tile.group] };
}

/** Who has just lost a full set through this tile changing hands, or null. */
export function setBroken(before: GameState, after: GameState, index: number): PlayerId | null {
  const tile = tileAt(index);
  const was = before.properties[index]?.owner;
  if (!isCountry(tile) || !was || after.properties[index]?.owner === was) return null;
  return ownsGroup(before, was, tile.group) && !ownsGroup(after, was, tile.group) ? was : null;
}

/** Every tile that belongs to a full set, with its owner. */
export function setTiles(state: GameState): Map<number, PlayerId> {
  const out = new Map<number, PlayerId>();
  for (const key of Object.keys(GROUPS)) {
    const group = Number(key) as GroupId;
    const owner = state.properties[GROUPS[group][0]]?.owner;
    if (owner && ownsGroup(state, owner, group)) for (const t of GROUPS[group]) out.set(t, state.properties[t].owner);
  }
  return out;
}

export const setsOwned = (state: GameState, playerId: PlayerId): number =>
  (Object.keys(GROUPS) as unknown as GroupId[]).filter((g) => ownsGroup(state, playerId, Number(g) as GroupId)).length;

/** How many times over a full set and festivals multiply the rent of a tile (1 when nothing does). */
export function rentTimes(state: GameState, index: number): number {
  const tile = tileAt(index);
  const prop = state.properties[index];
  if (!prop) return 1;
  const set = isCountry(tile) && ownsGroup(state, prop.owner, tile.group) ? ECONOMY.groupRentMultiplier : 1;
  return set * 2 ** prop.festival;
}

const art = (index: number): HTMLElement => {
  const tile = tileAt(index);
  if (tile.kind === 'country') return el('img', { class: 'pin__flag', src: FLAG_URL[tile.flag], alt: '' });
  return el('span', { class: 'pin__icon', 'aria-hidden': 'true' }, tile.kind === 'wonder' ? WONDER_ICON[tile.id] : tile.kind === 'start' ? '🏁' : CORNER_ICON[tile.kind]);
};

/** The marker over the tile a roll leads to: the number rolled, the place, and what it will cost. */
export function targetPin(steps: number, index: number, landing: Landing): HTMLElement {
  return el(
    'div',
    { class: ['pin pin--target', `is-${landing.tone}`] },
    el('b', { class: 'pin__steps num' }, String(steps)),
    el('span', { class: 'pin__text' }, el('span', { class: 'pin__name' }, art(index), tileName(index)), landing.text ? el('span', { class: 'pin__note num' }, landing.text) : null),
  );
}

/** The marker over the tile a finger picked, so the player can see which one it hit. */
export const choicePin = (index: number, note: string | null): HTMLElement =>
  el('div', { class: 'pin pin--target pin--choice' }, el('span', { class: 'pin__text' }, el('span', { class: 'pin__name' }, art(index), tileName(index)), note ? el('span', { class: 'pin__note num' }, note) : null));

/** A big amount of money rising from a tile. */
export function moneyPin(amount: number, label: string, times = 1): HTMLElement {
  return el(
    'div',
    { class: ['pin pin--money', amount < 0 && 'is-minus'] },
    el('span', { class: 'pin__label' }, label, times > 1 ? el('i', { class: 'pin__times' }, `×${times}`) : null),
    el('b', { class: 'pin__amount num' }, `${amount < 0 ? '−' : '+'}${money(Math.abs(amount))}`),
  );
}

/** Old rent → new rent, over each tile of a set that was just completed. */
export const rentPin = (from: number, to: number): HTMLElement =>
  el('div', { class: 'pin pin--rent num' }, el('s', {}, money(from)), el('b', {}, money(to)));

/** The announcement when one player holds a whole colour set. */
export function setBanner(state: GameState, playerId: PlayerId, set: ColourSet): HTMLElement {
  const held = Math.min(3, setsOwned(state, playerId));
  const player = playerById(state, playerId);
  return el(
    'div',
    { class: 'set-banner', style: `--group:${GROUP_COLOR[set.group]}`, role: 'status' },
    el('div', { class: 'set-banner__flags', 'aria-hidden': 'true' }, ...set.tiles.map((t) => el('span', { class: 'set-banner__flag' }, art(t)))),
    el('div', { class: 'set-banner__title' }, say('Colour monopoly!')),
    el('div', { class: 'set-banner__who' }, player.team === undefined ? say`${player.name} owns ${set.tiles.map(tileName).join(', ')}` : say`${TEAM[player.team].name} own ${set.tiles.map(tileName).join(', ')}`),
    el('div', { class: 'set-banner__stamp num' }, say`Rent ×${ECONOMY.groupRentMultiplier}`),
    el(
      'div',
      { class: 'set-banner__crown' },
      el('span', { 'aria-hidden': 'true' }, ...[1, 2, 3].map((n) => el('i', { class: n <= held && 'is-on' }, '♛'))),
      held >= 3 ? say('Triple Crown!') : say`${held} of 3 sets for the Triple Crown`,
    ),
  );
}
