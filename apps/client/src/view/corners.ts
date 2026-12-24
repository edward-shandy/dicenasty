import { BOARD, ECONOMY, GROUPS, SKILLS, allied, hasSkill, heldBySide, isCountry, isProperty, levelCost, playerById, priceRate, propertyTile, rentFor, sideCountries, takeoverCost, tileAt, upgradeOptions, wondersOwned } from '@dicenasty/engine';
import type { GameState, Player, PlayerId } from '@dicenasty/engine';
import { LEVEL_NAME, TOKEN_COLOR, WONDER_ICON, money, tileColor, tileName } from '../format';
import { bust } from './card';
import { el } from './dom';
import { FLAG_URL } from './flags';
import { stake } from './reach';
import { say } from '../i18n';

export type Corner = 'start' | 'island' | 'festival' | 'jet';

const files = import.meta.glob<string>(['../assets/corners/*.webp', '../assets/corners/small/*.webp'], { eager: true, query: '?url', import: 'default' });
export const cornerUrl = (corner: Corner, small = false): string => files[`../assets/corners/${small ? 'small/' : ''}${corner}.webp`];

export const isCorner = (kind: string): kind is Corner => kind === 'start' || kind === 'island' || kind === 'festival' || kind === 'jet';

export const CORNER_COLOR: Record<Corner, string> = { start: '#d61c34', island: '#0f7f94', festival: '#8d2f9f', jet: '#1f59b8' };

/** Fetches a corner's picture before its popup needs it. */
export function preloadCorner(corner: Corner): void {
  new Image().src = cornerUrl(corner);
}

/** The picture at the top of a corner's card, our own render of what stands on the tile (tools/blender/landmarks/corners.py). */
export const cornerArt = (corner: Corner, caption?: [string, string]): HTMLElement =>
  el(
    'div',
    { class: 'scene-art', style: `background-image:url("${cornerUrl(corner, true)}")` },
    el('img', { class: 'scene-art__img', src: cornerUrl(corner), alt: '' }),
    caption ? el('span', { class: 'scene-art__caption' }, el('b', {}, caption[0]), el('span', {}, caption[1])) : null,
  );

/** Three facts side by side: the number big, what it means under it. */
const perks = (...items: [icon: string, value: string, label: string][]): HTMLElement =>
  el('ul', { class: 'perks' }, ...items.map(([icon, value, label]) => el('li', {}, el('i', { 'aria-hidden': 'true' }, icon), el('b', { class: 'num' }, value), el('span', {}, label))));

/** Players the tile matters to right now, with their faces. */
const guests = (label: string, people: { player: Player; note: string }[]): HTMLElement | null =>
  people.length
    ? el(
        'div',
        { class: 'guests' },
        el('span', { class: 'guests__label' }, label),
        ...people.map(({ player, note }) => el('span', { class: 'guest', style: `--pc:${TOKEN_COLOR[player.token]}` }, el('i', { 'aria-hidden': 'true' }, bust(player)), el('b', {}, player.name), el('small', {}, note))),
      )
    : null;

/** What a corner does and who it touches now, for the tile's details. */
export function cornerFacts(state: GameState, corner: Corner): { title: string; sub: string; body: (HTMLElement | null)[] } {
  const playing = state.players.filter((p) => !p.bankrupt);
  switch (corner) {
    case 'start':
      return {
        title: say`Payday: ${money(ECONOMY.salary)}`,
        sub: say('Collect your salary every time you pass or land here. Each lap also unlocks a bigger building.'),
        body: [
          perks(['🏠', LEVEL_NAME[1], say('From the start')], ['🏡', LEVEL_NAME[2], say('After 1 lap')], ['🏨', LEVEL_NAME[3], say('After 2 laps')]),
          guests(say('Laps'), playing.map((player) => ({ player, note: String(player.laps) }))),
        ],
      };
    case 'island':
      return {
        title: say('Washed ashore'),
        sub: say('Land here and you are stuck until you roll doubles, pay bail, or wait it out.'),
        body: [
          perks(['🎲', say('1 in 6'), say('Doubles, each try')], ['⛵', money(ECONOMY.bail), say('Bail to leave now')], ['⏳', say('3 turns'), say('At the most')]),
          guests(say('On the island'), playing.filter((p) => p.strandedTurns > 0).map((player) => ({ player, note: say`${player.strandedTurns} left` }))),
        ],
      };
    case 'festival': {
      const on = Object.entries(state.properties).filter(([, p]) => p.festival > 0);
      return {
        title: say('Throw a party'),
        sub: say('Host the festival in one of your countries and its rent doubles, up to three times over.'),
        body: [
          perks(['🎈', '×2', say('First festival')], ['🎆', '×4', say('Second')], ['👑', '×8', say('Third')]),
          on.length
            ? el('div', { class: 'guests' }, el('span', { class: 'guests__label' }, say('Now on')), ...on.map(([i, p]) => el('span', { class: 'guest', style: `--pc:${tileColor(Number(i))}` }, face(Number(i)), el('b', {}, tileName(Number(i))), el('small', { class: 'num' }, `×${2 ** p.festival}`))))
            : null,
        ],
      };
    }
    case 'jet':
      return {
        title: say('Fly anywhere'),
        sub: say('Land here and your next turn starts at the gate: fly to any tile you like instead of rolling.'),
        body: [
          perks(['🗺️', '31', say('Destinations')], ['🎟️', say('Free'), say('No ticket to pay')], ['💵', money(ECONOMY.salary), say('If you pass START')]),
          guests(say('Ready to board'), playing.filter((p) => p.jetPending).map((player) => ({ player, note: say('next turn') }))),
        ],
      };
  }
}

/** A tile's flag, or the emblem of a tile without one. */
function face(tile: number): HTMLElement {
  const t = tileAt(tile);
  if (isCountry(t)) return el('img', { class: 'pin__flag', src: FLAG_URL[t.flag], alt: '' });
  return el('i', { class: 'pin__icon', 'aria-hidden': 'true' }, t.kind === 'wonder' ? WONDER_ICON[t.id] : t.kind === 'start' ? '🏁' : t.kind === 'festival' ? '🎉' : '📍');
}

/** One of a card's big choices: a picture, what it does, and what it costs or gives. */
export function choice(kind: string, icon: string, title: string, sub: string, onClick: () => void, disabled = false): HTMLButtonElement {
  const b = el('button', { class: ['choice', `choice--${kind}`], type: 'button' }, el('i', { 'aria-hidden': 'true' }, icon), el('b', {}, title), el('span', { class: 'num' }, sub));
  b.disabled = disabled;
  b.addEventListener('click', onClick);
  return b;
}

/** How far along a castaway is: one flag in the sand per turn. */
export function castawayDays(state: GameState, playerId: PlayerId, turnsLeft: number): HTMLElement {
  const total = Math.max(turnsLeft, hasSkill(state, playerById(state, playerId), 'ICEBREAKER') ? SKILLS.icebreakerTurns : 3);
  const day = total - turnsLeft + 1;
  return el(
    'ol',
    { class: 'days', 'aria-label': say`Turn ${day} of ${total} on the island` },
    ...Array.from({ length: total }, (_, i) => el('li', { class: [i + 1 < day && 'is-past', i + 1 === day && 'is-now'] }, el('b', { class: 'num' }, i + 1 < day ? '✕' : String(i + 1)), el('span', {}, i + 1 === day ? say('Today') : i + 1 < day ? say('Missed') : say('Turn')))),
    el('li', { class: 'days__home' }, el('b', { 'aria-hidden': 'true' }, '⛵'), el('span', {}, say('Free'))),
  );
}

export interface Destination {
  tile: number;
  why: string;
}

/** The most tempting places to fly to, best first. */
export function destinations(state: GameState, playerId: PlayerId, tiles: readonly number[], count = 4): Destination[] {
  const me = playerById(state, playerId);
  const cost = (tile: number) => levelCost(propertyTile(tile), 0, priceRate(state, me, propertyTile(tile)));
  const scored: (Destination & { score: number })[] = [];
  const add = (tile: number, why: string, score: number) => scored.push({ tile, why, score });
  for (const tile of tiles) {
    const t = BOARD[tile];
    if (t.kind === 'start') add(tile, say`${money(ECONOMY.salary)} payday`, 12);
    if (t.kind === 'festival' && sideCountries(state, playerId).length) add(tile, say('Host a festival'), 22);
    if (!isProperty(t)) continue;
    const held = state.properties[tile];
    const goal = stake(state, playerId, tile);
    // Winning beats everything, even paying the rent first; stopping a rival comes next.
    if (goal?.kind === 'win' && me.cash >= (held ? rentFor(state, tile) + takeoverCost(state, tile, me) : cost(tile))) {
      add(tile, say('Wins the match!'), 1_000);
      continue;
    }
    if (goal?.kind === 'stop' && !held && me.cash >= cost(tile)) {
      add(tile, say('Stops a rival!'), 400);
      continue;
    }
    if (!held) {
      if (cost(tile) > me.cash) continue;
      const wonders = wondersOwned(state, playerId);
      const completes = isCountry(t) && GROUPS[t.group].every((i) => i === tile || heldBySide(state, playerId, i));
      if (completes) add(tile, say('Completes a set'), 100 + t.price / 100);
      else if (t.kind === 'wonder') add(tile, wonders === 3 ? say('Fourth Wonder wins!') : say`Wonder, ${money(cost(tile))}`, wonders === 3 ? 500 : 60 + wonders * 15);
      else add(tile, say`For sale, ${money(t.price)}`, 20 + t.price / 200);
    } else if (allied(state, held.owner, playerId)) {
      const options = upgradeOptions(state, tile, me);
      if (options.length) add(tile, say`Build a ${LEVEL_NAME[options[options.length - 1].level]}`, 34 + Math.min(50, rentFor(state, tile) / 250));
    }
  }
  return scored.sort((a, b) => b.score - a.score || a.tile - b.tile).slice(0, count);
}

/** The jet's boarding pass: who flies, and quick picks for where to. */
export function boardingPass(state: GameState, playerId: PlayerId, tiles: readonly number[], onFly: (tile: number) => void): HTMLElement {
  const me = playerById(state, playerId);
  const picks = destinations(state, playerId, tiles);
  return el(
    'div',
    { class: 'pass', style: `--pc:${TOKEN_COLOR[me.token]}` },
    el(
      'div',
      { class: 'pass__head' },
      el('span', { class: 'pass__face', 'aria-hidden': 'true' }, bust(me)),
      el('span', { class: 'pass__field' }, el('small', {}, say('Passenger')), el('b', {}, me.name)),
      el('span', { class: 'pass__field' }, el('small', {}, say('Class')), el('b', {}, say('First'))),
      el('span', { class: 'pass__field' }, el('small', {}, say('To')), el('b', {}, say('Anywhere'))),
      el('span', { class: 'pass__code', 'aria-hidden': 'true' }),
    ),
    picks.length
      ? el(
          'div',
          { class: 'pass__picks' },
          ...picks.map(({ tile, why }) => {
            const b = el('button', { class: 'pick', type: 'button', style: `--tile:${isProperty(tileAt(tile)) ? tileColor(tile) : '#e0a93b'}`, 'aria-label': say`Fly to ${tileName(tile)}: ${why}` }, face(tile), el('b', {}, tileName(tile)), el('span', { class: 'num' }, why));
            b.addEventListener('click', () => onFly(tile));
            return b;
          }),
        )
      : null,
  );
}

/** Where a festival can be held, with the rent before and after. The best one is chosen to begin with. */
export function venues(state: GameState, playerId: PlayerId, tiles: readonly number[], onChange: (tile: number) => void): HTMLElement {
  const gain = (t: number) => rentFor(state, t);
  const order = [...tiles].sort((a, b) => gain(b) - gain(a) || a - b);
  const buttons = order.map((tile) => {
    const { owner, festival } = state.properties[tile];
    const rent = rentFor(state, tile);
    const b = el(
      'button',
      { class: 'venue', type: 'button', 'aria-pressed': String(tile === order[0]), style: `--tile:${tileColor(tile)}` },
      face(tile),
      el('b', {}, tileName(tile)),
      el('span', { class: 'venue__stack', 'aria-label': say`${festival} of 3 festivals` }, ...[0, 1, 2].map((i) => el('i', { class: i < festival && 'is-on', 'aria-hidden': 'true' }))),
      el('span', { class: 'venue__rent num' }, `${money(rent)} → `, el('strong', {}, money(rent * 2))),
      owner === playerId ? null : el('small', {}, `${playerById(state, owner).name}'s`),
    );
    b.addEventListener('click', () => {
      buttons.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      onChange(tile);
    });
    return b;
  });
  onChange(order[0]);
  return el('div', { class: 'venues', role: 'group', 'aria-label': say('Host country') }, ...buttons);
}

/** A strip with the corner's picture that crosses the screen when someone lands there. */
export function cornerBanner(corner: Corner, player: Player, title: string, sub: string): HTMLElement {
  return el(
    'div',
    { class: 'corner-banner', role: 'status', style: `--plate:${CORNER_COLOR[corner]};--pc:${TOKEN_COLOR[player.token]};background-image:url("${cornerUrl(corner)}")` },
    el('span', { class: 'corner-banner__face', 'aria-hidden': 'true' }, bust(player, corner === 'island' ? 'sad' : 'calm')),
    el('span', { class: 'corner-banner__text' }, el('b', {}, title), el('span', {}, sub)),
  );
}
