import { CARD_LEVELS, GRADES, LUCK_OF, LUCK_TEXT, SKILL_TEXT, luckChance } from '@dicenasty/engine';
import type { CharacterId, Grade } from '@dicenasty/engine';
import { CARDS, SHARDS, cardInUse, cardLevel, levelPrice, owns, splitCard } from '@dicenasty/room';
import type { CardId, Profile } from '@dicenasty/room';
import { SKILL_ICON } from '../format';
import { graphics } from '../three/graphics';
import { GRADE_NAME, amount, cardName, cardView, chance, characterName, coin, isHero, outfitUrl, sceneUrl, shard, skillFor, worldOf, WORLD_SCENE } from './card';
import { el, reducedMotion } from './dom';
import { ICON } from './icons';
import { button, priceButton } from './price';
import { picks, shelf, slot } from './shelf';
import type { Pick } from './shelf';
import { WORLD_NAME } from './voyage';
import { say } from '../i18n';

/** The order on the shelves: heroes, then the explorers side by side, best grade first. */
const SHELF: readonly CardId[] = [...GRADES].reverse().flatMap((g) => CARDS.filter((id) => splitCard(id).grade === g));

/** A line about each character, and the story under it. */
const TALE: Readonly<Record<CharacterId, { line: string; story: string }>> = {
  hana: {
    line: say('A blade as swift as falling petals.'),
    story: say('The finest sword of Sakura Bay. Hana wanders from city to city and talks owners into giving up their land before the blade ever leaves its sheath.'),
  },
  kai: {
    line: say('First to every Wonder, whatever the wind.'),
    story: say('Kai learned to sail under the lighthouse of Olive Coast. No Wonder is too far for this captain, and no harbour master dares to ask the full price.'),
  },
  sari: {
    line: say('Where Sari dances, cities rise.'),
    story: say('Sari dances in the temple courts of Nusantara. Builders keep time with every step, and houses stand where the golden scarf has passed.'),
  },
  raka: {
    line: say('Every road past the dragon has its price.'),
    story: say('Raka guards the volcano of Ember Isle, with dragon blood and very little patience. Travellers may pass, as long as they pay.'),
  },
  corgi: {
    line: say('Short legs, big heart, always first back home.'),
    story: say('An explorer from the islands of Nusantara who has been around the world more often than anyone, and still runs the last steps to START.'),
  },
  cat: {
    line: say('One look, and the dice know what to do.'),
    story: say('This cat grew up between the shrines of Sakura Bay. The bell on the collar rings whenever good fortune is near, and it rings a lot.'),
  },
  penguin: {
    line: say('Slides out of trouble without a scratch.'),
    story: say('The ice of Alpine Lake is this explorer\'s front yard. Tax collectors have tried to follow and are still slipping about out there.'),
  },
  turtle: {
    line: say('Slow to anger, impossible to move.'),
    story: say('Hatched in the warm ash of Ember Isle, with a shell as old as the mountain. Rents and rivals bounce off it alike.'),
  },
};

const look = (p: Profile | null, id: CardId) => {
  const { character, grade } = splitCard(id);
  const has = !!p && owns(p, id);
  return { character, grade, has, level: has ? cardLevel(p, id) : 1, used: has && cardInUse(p) === id };
};

/** Fetches the pictures of a card's page ahead of time. */
function preload(c: CharacterId): void {
  new Image().src = sceneUrl(WORLD_SCENE[worldOf(c)]);
}

// ---------------------------------------------------------------- the shelves

export function cardShelves(p: Profile | null, pick: Pick, on: { open(id: CardId): void; changed(): void }): HTMLElement[] {
  const of = (hero: boolean, title: string, art: string) =>
    shelf(pick, {
      title,
      art,
      all: SHELF.filter((id) => isHero(splitCard(id).character) === hero),
      grade: (id) => splitCard(id).grade,
      mine: (id) => !!p && owns(p, id),
      count: (mine, all) => say`${mine} of ${all} cards`,
      slot(id, i) {
        const { character, grade, has, level, used } = look(p, id);
        return slot({ 'data-card': id }, i, cardView(character, grade, has ? { level } : { missing: true }), used ? 'used' : has ? 'mine' : 'missing', () => preload(character), () => on.open(id));
      },
    });
  return [picks(pick, on.changed), of(true, say('Heroes'), ICON.crown), of(false, say('Companions'), ICON.paw)].filter((x) => x !== null);
}

// ---------------------------------------------------------------- the page of one card

export interface CardActions {
  open(id: CardId): void;
  craft(): void;
  level(): void;
  /** Plays with this card from now on; `false` puts the hero away. */
  play(on: boolean): void;
}

/** Everything about one card: its painting, its level, what it does and how to get it. `raised` plays the burst of light. */
export function cardPage(p: Profile | null, id: CardId, raised: boolean, on: CardActions): HTMLElement {
  const { character, grade, has, level, used } = look(p, id);
  const name = cardName(character, grade);
  const skill = skillFor(character);
  const luck = LUCK_TEXT[LUCK_OF[character].luck];
  const by = (n: number): CardId => SHELF[(SHELF.indexOf(id) + n + SHELF.length) % SHELF.length];
  preload(splitCard(by(1)).character);

  const turn = (n: 1 | -1, label: string) => {
    const b = el('button', { class: ['shop__turn', n < 0 ? 'is-prev' : 'is-next'], type: 'button', 'aria-label': label }, n < 0 ? '‹' : '›');
    b.addEventListener('click', () => on.open(by(n)));
    return b;
  };
  const thumbs = el(
    'nav',
    { class: 'thumbs', 'aria-label': say('All cards') },
    ...SHELF.map((other) => {
      const it = look(p, other);
      const b = el(
        'button',
        { class: ['thumb', !it.has && 'is-missing'], type: 'button', 'data-grade': it.grade, 'data-who': it.character, 'aria-label': cardName(it.character, it.grade), 'aria-current': other === id ? 'true' : null },
        el('img', { src: outfitUrl(it.character, it.grade)!, class: isHero(it.character) && 'is-hero', alt: '', draggable: 'false', decoding: 'async', loading: 'lazy' }),
      );
      b.addEventListener('click', () => on.open(other));
      return b;
    }),
  );
  // The strip opens on the card at hand, once it has its size.
  requestAnimationFrame(() => {
    const now = thumbs.querySelector<HTMLElement>('[aria-current]');
    if (now) thumbs.scrollTo({ left: now.offsetLeft - (thumbs.clientWidth - now.offsetWidth) / 2, top: now.offsetTop - (thumbs.clientHeight - now.offsetHeight) / 2 });
  });

  const card = cardView(character, grade, has ? { level } : {});
  const stage = el('div', { class: ['cardpage__stage', raised && 'is-raised'] }, el('div', { class: 'cardpage__card' }, card), turn(-1, say('Previous card')), turn(1, say('Next card')));
  leanable(stage);

  const action =
    !has
      ? priceButton(SHARDS.craft[grade], shard, p?.shards ?? 0, on.craft)
      : !used
        ? button(say('Use it'), '', () => on.play(true))
        : isHero(character)
          ? button(say('Play as an explorer'), 'is-quiet', () => on.play(false))
          : el('span', {}, say('In use ✓'));
  action.classList.add('shop__plate');
  const short = has ? 0 : SHARDS.craft[grade] - (p?.shards ?? 0);
  const how = !has
    ? say('In Explorer Packs, or for shards.')
    : isHero(character)
      ? used
        ? say('You bring them to every match, whichever seat you take.')
        : say('They come along whichever seat you take.')
      : used
        ? say`You play as ${characterName(character)} from now on.`
        : say`You will play as ${characterName(character)}, with this card.`;

  return el(
    'section',
    { class: 'cardpage', 'data-world': worldOf(character), 'aria-label': name },
    thumbs,
    stage,
    el(
      'div',
      { class: 'cardpage__text' },
      el('h3', { class: 'cardpage__name' }, el('span', {}, name)),
      el('div', { class: 'cardpage__chips' }, el('b', { class: 'shop__grade', 'data-grade': grade }, GRADE_NAME[grade]), el('span', { class: 'chip' }, isHero(character) ? say('Hero') : say('Companion')), el('span', { class: 'chip' }, WORLD_NAME[worldOf(character)])),
      el('p', { class: 'shop__line' }, TALE[character].line),
      el('i', { class: 'shop__rule', 'aria-hidden': 'true' }),
      has ? levelPanel(p!, id, character, grade, level, on.level) : null,
      el(
        'div',
        { class: 'panel' },
        el('h4', {}, say('What it does')),
        perk(SKILL_ICON[skill], say('SKILL'), SKILL_TEXT[skill].title, SKILL_TEXT[skill].text),
        perk('🍀', say`LUCK ${chance(luckChance(character, grade, level))}`, luck.title, luck.text, 'is-luck'),
      ),
      el('div', { class: 'panel' }, el('h4', {}, say('Story')), el('p', {}, TALE[character].story)),
      // Phones keep the button in view, and nothing but the button.
      el('p', { class: 'cardpage__how is-phone' }, how),
    ),
    el('div', { class: 'cardpage__deal' }, el('p', { class: 'cardpage__how' }, how), action, short > 0 ? el('small', {}, shard(), say`${amount(short)} more to go`) : null),
  );
}

const perk = (sign: string, tag: string, title: string, text: string, kind = ''): HTMLElement =>
  el('div', { class: ['perk', kind] }, el('i', { class: 'perk__icon', 'aria-hidden': 'true' }, sign), el('p', {}, el('b', {}, el('em', {}, tag), title), text));

function levelPanel(p: Profile, id: CardId, character: CharacterId, grade: Grade, level: number, raise: () => void): HTMLElement {
  const price = levelPrice(p, id);
  const now = chance(luckChance(character, grade, level));
  return el(
    'div',
    { class: 'panel panel--level' },
    el('b', { class: 'rung' }, say`Lv. ${level}`, el('small', {}, ` / ${CARD_LEVELS}`)),
    el('span', { class: 'rungs', 'aria-hidden': 'true' }, ...Array.from({ length: CARD_LEVELS }, (_, i) => el('i', { class: i < level && 'is-full' }))),
    el('span', { class: 'rung__luck' }, say('Luck'), ' ', el('b', { class: 'num' }, now), price === null ? null : el('b', { class: 'num is-next' }, ` → ${chance(luckChance(character, grade, level + 1))}`)),
    price === null ? el('span', { class: 'rung__top' }, say('Highest level')) : priceButton(price, coin, p.coins, raise, say('Level up')),
  );
}

/** The card leans towards the pointer, and the light on its foil runs along. */
function leanable(stage: HTMLElement): void {
  if (reducedMotion() || graphics.grade === 'low') return;
  stage.addEventListener('pointermove', (e) => {
    const box = stage.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width - 0.5;
    const y = (e.clientY - box.top) / box.height - 0.5;
    stage.classList.add('is-held');
    stage.style.setProperty('--x', x.toFixed(3));
    stage.style.setProperty('--y', y.toFixed(3));
  });
  for (const end of ['pointerleave', 'pointercancel']) stage.addEventListener(end, () => stage.classList.remove('is-held'));
}
