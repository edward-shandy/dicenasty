import { DICE, GRADES, SKILL_TEXT, characterOf, skillOf } from '@dicenasty/engine';
import type { Gear, TokenId } from '@dicenasty/engine';
import { PACK, leadingToken, levelOf } from '@dicenasty/room';
import type { Profile } from '@dicenasty/room';
import { SKILL_ICON } from '../format';
import { wallet } from '../net/profile';
import wide from '../assets/lobby/wide.webp?url';
import tall from '../assets/lobby/tall.webp?url';
import { GRADE_NAME, amount, bust, cardName, characterName, coin, gleamingDie, hasCostume, outfitUrl, shard } from './card';
import { el } from './dom';
import { openNickname } from './account';
import { ART, ICON } from './icons';
import type { ShopTab } from './shop';
import { air } from './voyage';
import { say } from '../i18n';
import { nickname } from '../nickname';

export interface HubActions {
  play(): void;
  online(): void;
  shop(tab: ShopTab): void;
  save(): void;
}

const TALL = '(max-aspect-ratio: 1/1)';

/** Asks for the painting early, so the hub opens on it. */
export function preloadHub(): void {
  new Image().src = matchMedia(TALL).matches ? tall : wide;
}

/** Who stands in the hub: the hero in use, or else the explorer they picked or have the best card of. */
const leader = (p: Profile | null): { token: TokenId; gear: Gear } => {
  const token = leadingToken(p);
  return { token, gear: wallet.gear(token) ?? {} };
};

/** 1.2M rather than 1,234,567, so the purse fits beside the name on a phone. */
const short = (n: number): string => (n < 100_000 ? amount(n) : n.toLocaleString('en-US', { notation: 'compact', maximumFractionDigits: 1 }));

const button = (className: string, label: string | null, run: () => void, ...children: (Node | string | null)[]): HTMLButtonElement => {
  const b = el('button', { class: className, type: 'button', 'aria-label': label }, ...children);
  b.addEventListener('click', run);
  return b;
};

const art = (className: string, svg: string): HTMLElement => {
  const box = el('span', { class: className, 'aria-hidden': 'true' });
  box.innerHTML = svg;
  return box;
};

/**
 * Where a player is between matches: their character before a town by the sea, coins on top, their things along the
 * bottom and the way into a match in the corner.
 */
export function renderHub(host: HTMLElement, actions: HubActions): void {
  const rename = () => openNickname(sync);
  const face = el('span', { class: 'hub__face', 'aria-hidden': 'true' });
  face.addEventListener('click', rename);
  const called = el('b');
  const pen = el('i', { class: 'hub__pen', 'aria-hidden': 'true' });
  pen.innerHTML = ICON.pen;
  const nick = button('hub__nick', null, rename, called, pen);
  const status = button('hub__status', null, actions.save);
  const level = el('b');
  const far = el('small', { class: 'num' });
  const fill = el('i');
  const exp = el('div', { class: 'hub__exp', role: 'img' }, level, far, el('span', {}, fill));
  // On a phone held upright the level sits on the portrait, where there is room.
  const badge = el('b', { class: 'hub__lv', 'aria-hidden': 'true' });
  const me = el('div', { class: 'hub__me' }, face, badge, el('div', { class: 'hub__id' }, nick, status, exp));

  const coins = el('b', { class: 'num' });
  const shards = el('b', { class: 'num' });
  const purse = button('hub__purse', null, () => actions.shop('pack'), el('span', {}, coin(), coins, art('hub__plus', ICON.plus)), el('span', {}, shard(), shards, art('hub__plus', ICON.plus)));

  const picture = el('img', { alt: '', draggable: 'false', decoding: 'async' });
  const who = button('hub__who', null, () => actions.shop('cards'), picture);
  const name = el('h1', { class: 'hub__name' });
  const tag = el('span', { class: 'grade-tag' });
  const skill = el('p', { class: 'hub__skill' });
  const die = button('hub__die hub__rim', null, () => actions.shop('dice'));

  const shop = button('hub__tab', null, () => actions.shop('pack'), art('hub__art', ART.shop), say('Shop'));
  const dice = el('span', { class: 'hub__dice', 'aria-hidden': 'true' });
  const tabs = el(
    'nav',
    { class: 'hub__tabs hub__rim', 'aria-label': say('Your things') },
    shop,
    button('hub__tab', null, () => actions.shop('cards'), art('hub__art', ART.cards), say('Cards')),
    button('hub__tab', null, () => actions.shop('dice'), dice, say('Dice')),
  );
  const play = button('hub__play', null, actions.play, art('hub__art', ART.die), el('span', {}, el('b', {}, say('PLAY')), el('small', {}, say('on this device'))));
  const online = button('hub__online', null, actions.online, art('hub__art', ICON.friends), el('span', {}, el('b', {}, say('ONLINE')), el('small', {}, say('with friends'))));

  const page = el(
    'main',
    { class: 'hub voyage voyage--still', 'data-theme': 'sakura' },
    el('div', { class: 'hub__view', 'aria-hidden': 'true' }, el('picture', {}, el('source', { media: TALL, srcset: tall }), el('img', { src: wide, alt: '', draggable: 'false' }))),
    air(),
    el('div', { class: 'hub__halo', 'aria-hidden': 'true' }),
    who,
    el('section', { class: 'hub__about' }, tag, name, skill, die),
    el('header', { class: 'hub__top' }, me, purse),
    el('footer', { class: 'hub__bar' }, tabs, el('div', { class: 'hub__go' }, online, play)),
  );

  const sync = () => {
    // Another screen has taken over.
    if (up && !page.isConnected) return off();
    const p = wallet.profile;
    const look = leader(p);
    const { grade, die: used = 'ivory' } = look.gear;
    const character = characterOf(look);
    face.replaceChildren(bust(look));
    called.textContent = nickname() || say('Explorer');
    nick.setAttribute('aria-label', say`${called.textContent}. Change your nickname`);
    status.textContent = wallet.linked ? say('✓ Saved') : say('Guest · save game');
    me.classList.toggle('is-saved', wallet.linked);
    const rung = levelOf(p?.exp);
    level.textContent = badge.textContent = say`Lv. ${rung.level}`;
    far.textContent = `${amount(rung.into)} / ${amount(rung.need)}`;
    fill.style.width = `${(rung.into / rung.need) * 100}%`;
    exp.setAttribute('aria-label', say`Level ${rung.level}: ${rung.into} of ${rung.need} EXP`);
    coins.textContent = short(p?.coins ?? 0);
    shards.textContent = short(p?.shards ?? 0);
    purse.setAttribute('aria-label', say`${amount(p?.coins ?? 0)} coins, ${amount(p?.shards ?? 0)} shards`);

    const src = outfitUrl(character, grade)!;
    if (!picture.src.endsWith(src)) picture.src = src;
    page.dataset.grade = grade ?? 'plain';
    page.classList.toggle('is-costumed', hasCostume(character, grade));
    name.textContent = grade ? cardName(character, grade) : characterName(character);
    name.classList.toggle('is-long', name.textContent.length > 8);
    who.setAttribute('aria-label', say`${name.textContent}. Choose your card`);
    tag.hidden = !grade;
    if (grade) {
      tag.dataset.grade = grade;
      tag.textContent = `${GRADE_NAME[grade]} · ${say`Lv. ${look.gear?.level ?? 1}`}`;
    }
    const ability = skillOf(look);
    const rank = grade ? GRADES.indexOf(grade) + 1 : 0;
    skill.replaceChildren(el('b', {}, `${SKILL_ICON[ability]} ${SKILL_TEXT[ability].title}`, el('span', { class: 'hub__stars', 'aria-hidden': 'true' }, ...Array.from({ length: rank }, () => el('i')))), SKILL_TEXT[ability].text);
    die.replaceChildren(gleamingDie(used), el('span', {}, DICE[used].name), art('hub__next', ICON.next));
    die.setAttribute('aria-label', say`${DICE[used].name}. Choose your die`);
    // With only the plain die, the best one on sale invites.
    const shown = used === 'ivory' ? 'genesis' : used;
    dice.dataset.die = shown;
    dice.replaceChildren(gleamingDie(shown));
    shop.classList.toggle('has-news', !!p?.freePacks || (p?.coins ?? 0) >= PACK.price);
  };
  let up = false;
  const off = wallet.onChange(sync);
  sync();

  host.replaceChildren(page);
  up = true;
  requestAnimationFrame(() => page.classList.add('voyage--open'));
  play.focus({ preventScroll: true });
  // A match may have paid since; someone without a profile gets one at the shop or in a room, not for looking around.
  if (wallet.code) void wallet.open().catch(() => {});
}
