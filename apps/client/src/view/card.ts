import { DICE, GRADES, HERO_IDS, LUCK_OF, LUCK_TEXT, SKILL_TEXT, luckChance, skillOf } from '@dicenasty/engine';
import type { CharacterId, DieId, Grade, HeroId, Player, TokenId } from '@dicenasty/engine';
import { TOKEN_NAME } from '@dicenasty/room';
import { SKILL_ICON } from '../format';
import type { Theme } from '../three/theme';
import { el } from './dom';
import { faceUrl } from './feelings';
import type { Feeling } from './feelings';
import { WORLD_NAME } from './voyage';
import { say } from '../i18n';

const pictures = import.meta.glob<string>(['../assets/cards/*.webp', '../assets/dice/*.webp', '../assets/crew/*.webp', '../assets/scenes/*.webp'], { eager: true, query: '?url', import: 'default' });
const picture = (path: string): string => pictures[`../assets/${path}.webp`];

interface Character {
  world: Theme;
  /** What the card is called, by grade. */
  names: Partial<Record<Grade, string>>;
}

const CHARACTERS: Record<CharacterId, Character> = {
  corgi: { world: 'nusantara', names: { rare: 'Corgi', epic: 'Brave Corgi', legend: 'Raja Corgi' } },
  cat: { world: 'sakura', names: { rare: 'Cat', epic: 'Clever Cat', legend: 'Fortune Cat' } },
  penguin: { world: 'alpine', names: { rare: 'Penguin', epic: 'Polar Penguin', legend: 'Frost King' } },
  turtle: { world: 'volcano', names: { rare: 'Turtle', epic: 'Ember Turtle', legend: 'Magma Guardian' } },
  hana: { world: 'sakura', names: { mythic: 'Hana' } },
  kai: { world: 'mediterranean', names: { mythic: 'Captain Kai' } },
  sari: { world: 'nusantara', names: { mythic: 'Sari' } },
  raka: { world: 'volcano', names: { mythic: 'Raka' } },
};

export const isHero = (c: CharacterId): c is HeroId => (HERO_IDS as readonly CharacterId[]).includes(c);
export const cardName = (c: CharacterId, grade: Grade): string => CHARACTERS[c].names[grade] ?? c;
export const characterName = (c: CharacterId): string => (isHero(c) ? cardName(c, 'mythic') : TOKEN_NAME[c]);
const skillFor = (c: CharacterId) => skillOf(isHero(c) ? { token: 'cat', gear: { hero: c } } : { token: c });

/** The character on a clear ground, as this grade dresses them. */
export const outfitUrl = (c: CharacterId, grade?: Grade): string | undefined =>
  isHero(c) ? picture(`cards/${c}-cut`) : picture(grade === 'legend' ? `cards/${c}-legend` : `crew/${c}${grade === 'epic' ? '-win' : ''}`);

/** One die, or for a splendid one also two over water. */
export const diePicture = (die: DieId, attrs: Record<string, string> = {}, pair = false): HTMLImageElement => el('img', { src: picture(`dice/${die}${pair ? '-pair' : ''}`), alt: '', draggable: 'false', decoding: 'async', ...attrs });

/** The still picture with a gleam that passes over it now and then, for where a live die would be too much. */
export const gleamingDie = (die: DieId): HTMLElement => el('span', { class: 'gleam', style: `--pic: url("${picture(`dice/${die}`)}")` }, diePicture(die));

/** Every die has a painting of its own in the shop, and a line about it. */
export const DIE_SCENE: Readonly<Record<DieId, { icon: string; line: string }>> = {
  ivory: { icon: '⛵', line: say('Smooth and honest, the die of every first voyage.') },
  jade: { icon: '🎋', line: say('Carved from river jade, calm in the hand and sure of its aim.') },
  ice: { icon: '❄️', line: say('Cut from a glacier that never melts, under the northern lights.') },
  lava: { icon: '🌋', line: say('Still warm from the heart of the mountain.') },
  sakura: { icon: '🌸', line: say('A delicate die adorned with blooming sakura, carrying the beauty of spring.') },
  genesis: { icon: '☀️', line: say('The first light of the world, set in gold and rubies.') },
  star: { icon: '👑', line: say('A galaxy held in gold, thrown only by the one who rules the board.') },
};
/** The die on a small cut of its painting, for the list. */
export const dieTile = (die: DieId): HTMLElement =>
  el('span', { class: 'shop__stage', 'aria-hidden': 'true' }, el('img', { src: picture(`scenes/${die}-tile`), alt: '', draggable: 'false', decoding: 'sync' }), gleamingDie(die));

/** The big pictures of a die's page, kept once they are here, so going back and forth never waits twice. */
const art = new Map<DieId, { ready: boolean; done: Promise<void> }>();

/** Fetches and decodes the pictures of a die's page ahead of time. */
export function loadDieArt(die: DieId): { ready: boolean; done: Promise<void> } {
  const known = art.get(die);
  if (known) return known;
  const one = (src: string): Promise<void> => Object.assign(new Image(), { src }).decode();
  const entry = {
    ready: false,
    done: Promise.all([one(picture(`scenes/${die}`)), one(picture(`dice/${die}-pair`))]).then(
      () => void (entry.ready = true),
      // Offline: the next visit asks again, and the soft colours stay until then.
      () => void art.delete(die),
    ),
  };
  art.set(die, entry);
  return entry;
}

/**
 * The painting, with its dice standing in it. Until both are here a soft copy of the small picture holds the place;
 * with the painting `before` it at hand, the new one fades in over that.
 */
export function dieScene(die: DieId, dice: HTMLElement, before: Element | null): HTMLElement {
  const { ready, done } = loadDieArt(die);
  const painting = el('div', { class: ['shop__painting', !ready && 'is-waiting'] }, el('img', { src: picture(`scenes/${die}`), alt: '', draggable: 'false', decoding: 'sync' }), dice);
  void done.then(() => painting.classList.remove('is-waiting'));
  if (ready && before) setTimeout(() => before.remove(), 500);
  return el('div', { class: 'shop__scene', style: `--soft:url("${picture(`scenes/${die}-tile`)}")` }, ready ? before as HTMLElement | null : null, painting);
}

export const GRADE_NAME: Record<Grade, string> = { rare: say('Rare'), epic: say('Epic'), legend: say('Legend'), mythic: say('Mythic') };
export const stars = (grade: Grade): string => '★'.repeat(GRADES.indexOf(grade) + 1);

export const coin = (): HTMLElement => el('i', { class: 'coin', 'aria-hidden': 'true' });
export const shard = (): HTMLElement => el('i', { class: 'shard', 'aria-hidden': 'true' });
export const amount = (n: number): string => n.toLocaleString('en-US');

const chance = (x: number): string => `${Math.round(x * 100)}%`;

/** A collectible card. `missing` keeps an explorer's outfit a secret; a hero's painting shows, in the dark. */
export function cardView(c: CharacterId, grade: Grade, { badge = GRADE_NAME[grade], missing = false }: { badge?: string; missing?: boolean } = {}): HTMLElement {
  const { world } = CHARACTERS[c];
  const name = cardName(c, grade);
  const inside =
    grade === 'mythic'
      ? [
          el('img', { class: 'gcard__paint', src: picture(`cards/${c}`), alt: '', draggable: 'false', decoding: 'sync' }),
          el('b', { class: 'gcard__title' }, name),
          el('span', { class: 'gcard__perk', title: SKILL_TEXT[skillFor(c)].title }, SKILL_ICON[skillFor(c)]),
          el('span', { class: 'gcard__stars' }, stars(grade)),
          el('span', { class: 'gcard__luck' }, say('LUCK'), el('b', {}, chance(luckChance(c, grade)))),
        ]
      : [
          missing ? el('b', { class: 'gcard__secret' }, '?') : el('img', { class: ['gcard__who', grade !== 'legend' && 'gcard__who--plain'], src: outfitUrl(c, grade)!, alt: '', draggable: 'false', decoding: 'sync' }),
          el('span', { class: 'gcard__foot' }, el('span', { class: 'gcard__stars' }, stars(grade)), el('b', { class: name.length > 12 && 'is-long' }, name), el('i', {}, WORLD_NAME[world])),
        ];
  return el(
    'div',
    { class: ['gcard', missing && 'is-missing'], 'data-grade': grade, 'data-who': c, role: 'img', 'aria-label': `${name}, ${GRADE_NAME[grade]}${missing ? say(', not yours yet') : ''}`, style: `--bg:url("${picture(`cards/bg-${world}`)}")` },
    el('span', { class: 'gcard__in' }, ...inside),
    el('span', { class: 'gcard__foil' }),
    el('span', { class: 'gcard__grade' }, badge),
  );
}

/** What a character can do: the skill every grade has, and the luck of this one. */
export function abilities(c: CharacterId, grade?: Grade): HTMLElement {
  const skill = SKILL_TEXT[skillFor(c)];
  const luck = LUCK_TEXT[LUCK_OF[c].luck];
  return el(
    'div',
    { class: 'perkbox' },
    el('p', {}, el('b', {}, el('em', {}, say('SKILL')), skill.title), skill.text),
    grade ? el('p', {}, el('b', {}, el('em', { class: 'is-luck' }, say`LUCK ${chance(luckChance(c, grade))}`), luck.title), luck.text) : null,
  );
}

export function dieAbilities(die: DieId): HTMLElement {
  const { ability, luck, luckTitle } = DICE[die];
  return el(
    'div',
    { class: 'perkbox' },
    ability ? el('p', {}, el('b', {}, el('em', {}, say('ABILITY')), ability.title), ability.text) : el('p', {}, say('The plain die everyone starts with.')),
    luck ? el('p', {}, el('b', {}, el('em', { class: 'is-luck' }, say`LUCK ${chance(luck)}`), luckTitle), say('A roll turns into a double.')) : null,
  );
}

/** How an explorer's luck grows from grade to grade, with the one at hand marked. */
export const luckByGrade = (token: TokenId, grade: Grade): HTMLElement =>
  el(
    'div',
    { class: 'luckrow' },
    ...(['rare', 'epic', 'legend'] as const).map((g) => el('span', { 'data-grade': g, class: g === grade && 'is-now' }, GRADE_NAME[g], el('b', {}, chance(luckChance(token, g))))),
  );

type Look = Pick<Player, 'token' | 'gear'>;

/** A player's face for a small round frame: their hero's, or their explorer's. */
export const bust = ({ token, gear }: Look, feeling: Feeling = 'calm'): HTMLImageElement =>
  gear?.hero ? el('img', { class: 'is-hero', src: faceUrl(gear.hero, feeling), alt: '', draggable: 'false', decoding: 'async' }) : outfit(token, feeling === 'sad' ? 'lose' : undefined);

const outfit = (token: TokenId, pose?: 'win' | 'lose'): HTMLImageElement => el('img', { src: picture(`crew/${token}${pose ? `-${pose}` : ''}`), alt: '', draggable: 'false', decoding: 'async' });

/** A player standing on a stage, cheering or down in the dumps. */
export const standing = ({ token, gear }: Look, pose: 'win' | 'lose'): HTMLImageElement =>
  gear?.hero ? el('img', { class: 'is-hero', src: outfitUrl(gear.hero)!, alt: '', draggable: 'false', decoding: 'async' }) : outfit(token, pose);

