import { DICE, SKILL_TEXT, characterOf, skillOf } from '@dicenasty/engine';
import type { Gear, TokenId } from '@dicenasty/engine';
import { PACK, leadingToken } from '@dicenasty/room';
import type { Profile } from '@dicenasty/room';
import { SKILL_ICON } from '../format';
import type { Mood, Theme } from '../three/theme';
import { wallet } from '../net/profile';
import { GRADE_NAME, amount, bust, cardName, characterName, coin, gleamingDie, outfitUrl, shard } from './card';
import { el } from './dom';
import { openNickname } from './account';
import { ICON } from './icons';
import type { ShopTab } from './shop';
import { air, backdrop } from './voyage';
import { say } from '../i18n';
import { nickname } from '../nickname';

export interface HubActions {
  play(): void;
  online(): void;
  shop(tab: ShopTab): void;
  save(): void;
}

/** Who stands in the hub: the hero in use, or else the explorer with the best card. */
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

/**
 * Where a player is between matches: their character in front of an island, coins on top, their things along the
 * bottom and the way into a match in the corner.
 */
export function renderHub(host: HTMLElement, theme: Theme, mood: Mood, actions: HubActions): void {
  const rename = () => openNickname(sync);
  const face = el('span', { class: 'hub__face', 'aria-hidden': 'true' });
  face.addEventListener('click', rename);
  const called = el('b');
  const pen = el('i', { class: 'hub__pen', 'aria-hidden': 'true' });
  pen.innerHTML = ICON.pen;
  const nick = button('hub__nick', null, rename, called, pen);
  const status = button('hub__status', null, actions.save);
  const me = el('div', { class: 'hub__me' }, face, el('div', { class: 'hub__id' }, nick, status));

  const coins = el('b', { class: 'num' });
  const shards = el('b', { class: 'num' });
  const purse = button('hub__purse', null, () => actions.shop('pack'), el('span', {}, coin(), coins), el('span', {}, shard(), shards));

  const picture = el('img', { alt: '', draggable: 'false', decoding: 'async' });
  const who = button('hub__who', null, () => actions.shop('cards'), picture);
  const name = el('h1', { class: 'hub__name' });
  const tag = el('span', { class: 'grade-tag' });
  const skill = el('p', { class: 'hub__skill' });
  const die = button('hub__die', null, () => actions.shop('dice'));

  const pack = el('span', { class: 'hub__pack', 'aria-hidden': 'true' }, el('img', { src: outfitUrl('hana')!, alt: '', draggable: 'false' }));
  const fan = el('span', { class: 'hub__fan', 'aria-hidden': 'true' }, el('i'), el('i'));
  const shop = button('hub__tab', null, () => actions.shop('pack'), pack, say('Shop'));
  const dice = el('span', { class: 'hub__dice', 'aria-hidden': 'true' });
  const tabs = el(
    'nav',
    { class: 'hub__tabs', 'aria-label': say('Your things') },
    shop,
    button('hub__tab', null, () => actions.shop('cards'), fan, say('Cards')),
    button('hub__tab', null, () => actions.shop('dice'), dice, say('Dice')),
  );
  const play = button('btn btn--gold hub__play', null, actions.play, say('PLAY'), el('small', {}, say('on this device')));
  const online = button('btn hub__online', null, actions.online, say('ONLINE'), el('small', {}, say('with friends')));

  const page = el(
    'main',
    { class: 'hub voyage voyage--still', 'data-theme': theme, 'data-mood': mood },
    el('div', { class: 'hub__view', 'aria-hidden': 'true' }, backdrop(theme, mood)),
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
    coins.textContent = short(p?.coins ?? 0);
    shards.textContent = short(p?.shards ?? 0);
    purse.setAttribute('aria-label', say`${amount(p?.coins ?? 0)} coins, ${amount(p?.shards ?? 0)} shards`);

    const src = outfitUrl(character, grade)!;
    if (!picture.src.endsWith(src)) picture.src = src;
    page.dataset.grade = grade ?? 'plain';
    name.textContent = grade ? cardName(character, grade) : characterName(character);
    who.setAttribute('aria-label', say`${name.textContent}. Choose your card`);
    tag.hidden = !grade;
    if (grade) {
      tag.dataset.grade = grade;
      tag.textContent = GRADE_NAME[grade];
    }
    const ability = skillOf(look);
    skill.replaceChildren(el('b', {}, `${SKILL_ICON[ability]} ${SKILL_TEXT[ability].title}`), SKILL_TEXT[ability].text);
    die.replaceChildren(gleamingDie(used), el('span', {}, DICE[used].name));
    die.setAttribute('aria-label', say`${DICE[used].name}. Choose your die`);
    // With only the plain die, the best one on sale invites.
    const shown = used === 'ivory' ? 'genesis' : used;
    dice.dataset.die = shown;
    dice.replaceChildren(gleamingDie(shown));
    shop.classList.toggle('has-news', (p?.coins ?? 0) >= PACK.price);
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
