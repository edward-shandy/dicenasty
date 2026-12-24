import { DICE, GRADES, HERO_IDS, luckChance, skillOf } from '@dicenasty/engine';
import type { CharacterId, DieId, Grade, HeroId, Player, TokenId } from '@dicenasty/engine';
import { GM_DIE, TOKEN_NAME } from '@dicenasty/room';
import type { Theme } from '../three/theme';
import { el } from './dom';
import { faceUrl } from './feelings';
import type { Feeling } from './feelings';
import { say } from '../i18n';

const pictures = import.meta.glob<string>(['../assets/cards/*.webp', '../assets/dice/*.webp', '../assets/crew/*.webp', '../assets/scenes/*.webp'], { eager: true, query: '?url', import: 'default' });
const picture = (path: string): string => pictures[`../assets/${path}.webp`];

interface Character {
  world: Theme;
  /** What the card is called, by grade. */
  names: Partial<Record<Grade, string>>;
}

const CHARACTERS: Record<CharacterId, Character> = {
  corgi: { world: 'nusantara', names: { rare: 'Corgi', epic: 'Captain Corgi', legend: 'Raja Corgi' } },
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
export const skillFor = (c: CharacterId) => skillOf(isHero(c) ? { token: 'cat', gear: { hero: c } } : { token: c });

export const worldOf = (c: CharacterId): Theme => CHARACTERS[c].world;

/** The painting of each world at dusk, for behind the pages of its characters. */
export const WORLD_SCENE: Readonly<Record<Theme, string>> = { sakura: 'sakura', mediterranean: 'coast', nusantara: 'isles', volcano: 'lava', alpine: 'ice' };
export const sceneUrl = (scene: string): string => picture(`scenes/${scene}`);

/** The costume made for this very card, if there is one. */
const costume = (c: CharacterId, grade?: Grade): string | undefined => picture(`cards/${c}-${grade}`);
export const hasCostume = (c: CharacterId, grade?: Grade): boolean => !!costume(c, grade);

/** The character on a clear ground, as this grade dresses them. */
export const outfitUrl = (c: CharacterId, grade?: Grade): string | undefined =>
  isHero(c) ? picture(`cards/${c}-cut`) : (costume(c, grade) ?? picture(`crew/${c}${grade === 'epic' ? '-win' : ''}`));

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

export const chance = (x: number): string => `${Math.round(x * 1000) / 10}%`;

interface CardLook {
  badge?: string;
  missing?: boolean;
  /** Shown in the corner; leave it out for a card that isn't anybody's yet. */
  level?: number;
}

/** The gold frame every card and die comes in: its picture, name, stars, luck and foil. */
function frame(grade: Grade, name: string, luck: number, attrs: Record<string, string>, { badge = GRADE_NAME[grade], missing = false, level }: CardLook, ground: string, ...art: HTMLElement[]): HTMLElement {
  const odds = chance(luck);
  return el(
    'div',
    { class: ['gcard', missing && 'is-missing'], 'data-grade': grade, role: 'img', 'aria-label': `${name}, ${GRADE_NAME[grade]}${level ? `, ${say`Lv. ${level}`}` : ''}${missing ? say(', not yours yet') : ''}`, style: `--bg:url("${ground}")`, ...attrs },
    el(
      'span',
      { class: 'gcard__in' },
      ...art,
      el('span', { class: 'gcard__foot' }, el('b', { class: name.length > 11 && 'is-long' }, name), el('span', { class: 'gcard__stars' }, stars(grade))),
      luck ? el('span', { class: 'gcard__luck' }, say('LUCK'), el('b', { class: odds.length > 3 && 'is-long' }, odds)) : null,
    ),
    missing ? null : el('span', { class: 'gcard__foil' }, ...Array.from({ length: { rare: 0, epic: 2, legend: 4, mythic: 6 }[grade] }, () => el('i'))),
    el('span', { class: 'gcard__grade' }, badge),
    level ? el('span', { class: 'gcard__level' }, say`Lv. ${level}`) : null,
  );
}

/** A collectible card. One that is `missing` stands in the dark. */
export function cardView(c: CharacterId, grade: Grade, look: CardLook = {}): HTMLElement {
  const paint = isHero(c) ? 'gcard__paint' : ['gcard__who', !hasCostume(c, grade) && 'gcard__who--plain'];
  const src = isHero(c) ? picture(`cards/${c}`) : outfitUrl(c, grade)!;
  return frame(grade, cardName(c, grade), luckChance(c, grade, look.level), { 'data-who': c }, look, picture(`cards/bg-${worldOf(c)}`), el('img', { class: paint, src, alt: '', draggable: 'false', decoding: 'sync' }));
}

/** How rare each die is. */
export const DIE_GRADE: Readonly<Record<DieId, Grade>> = { star: 'mythic', genesis: 'mythic', sakura: 'epic', lava: 'legend', ice: 'rare', jade: 'epic', ivory: 'rare' };
export const dieGradeName = (die: DieId): string => (die === GM_DIE ? say('Game master') : GRADE_NAME[DIE_GRADE[die]]);

/** A die over the water of its own painting, in the same frame as the cards. */
export const dieCard = (die: DieId): HTMLElement =>
  frame(DIE_GRADE[die], DICE[die].name, DICE[die].luck, { 'data-die': die }, { badge: dieGradeName(die) }, picture(`scenes/${die}-tile`), gleamingDie(die));

export function dieAbilities(die: DieId): HTMLElement {
  const { ability, luck, luckTitle } = DICE[die];
  return el(
    'div',
    { class: 'perkbox' },
    ability ? el('p', {}, el('b', {}, el('em', {}, say('ABILITY')), ability.title), ability.text) : el('p', {}, say('The plain die everyone starts with.')),
    luck ? el('p', {}, el('b', {}, el('em', { class: 'is-luck' }, say`LUCK ${chance(luck)}`), luckTitle), say('A roll turns into a double.')) : null,
  );
}

type Look = Pick<Player, 'token' | 'gear'>;

/** A player's face for a small round frame: their hero's, or their explorer's. */
export const bust = ({ token, gear }: Look, feeling: Feeling = 'calm'): HTMLImageElement =>
  gear?.hero ? el('img', { class: 'is-hero', src: faceUrl(gear.hero, feeling), alt: '', draggable: 'false', decoding: 'async' }) : outfit(token, feeling === 'sad' ? 'lose' : undefined);

const outfit = (token: TokenId, pose?: 'win' | 'lose'): HTMLImageElement => el('img', { src: picture(`crew/${token}${pose ? `-${pose}` : ''}`), alt: '', draggable: 'false', decoding: 'async' });

/** A player standing on a stage in the costume of their card, or else cheering or down in the dumps. */
export const standing = ({ token, gear }: Look, pose: 'win' | 'lose'): HTMLImageElement => {
  const who = gear?.hero ?? token;
  const src = gear?.hero ? outfitUrl(who) : (costume(who, gear?.grade) && picture(`cards/${token}-${gear!.grade}${pose === 'lose' ? '-sad' : ''}`));
  return src ? el('img', { class: gear?.hero ? 'is-hero' : 'is-costumed', src, alt: '', draggable: 'false', decoding: 'async' }) : outfit(token, pose);
};

