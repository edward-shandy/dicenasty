import { SKILL_TEXT, characterOf, skillOf } from '@dicenasty/engine';
import type { Gear, TokenId } from '@dicenasty/engine';
import { SKILL_ICON, TOKEN_COLOR } from '../format';
import type { Mood, Theme } from '../three/theme';
import { GRADE_NAME, diePicture, outfitUrl } from './card';
import { el } from './dom';
import { backdrop } from './voyage';
import { wordmark } from './wordmark';
import { say } from '../i18n';

/** The four explorers as 3D portraits on a clear ground, rendered by tools/blender/voyage/portraits.py. */
const portraits = import.meta.glob<string>('../assets/crew/*.webp', { eager: true, query: '?url', import: 'default' });

export const portrait = (token: TokenId): HTMLElement =>
  el('img', { class: 'crew-card__pic', src: portraits[`../assets/crew/${token}.webp`], alt: '', width: 440, height: 400 });

/** One player's card: the explorer, whatever names them, their skill, and a foot with the seat's controls or state. */
export function crewCard(token: TokenId, seat: number, name: HTMLElement, foot: HTMLElement, gear?: Gear, onWear?: () => void): HTMLElement {
  const card = el(
    'div',
    { class: 'crew-card', style: `--pc:${TOKEN_COLOR[token]}` },
    el('div', { class: 'crew-card__art' }, portrait(token), el('b', { class: 'crew-card__seat' }, `P${seat}`)),
    el(
      'div',
      { class: 'crew-card__body' },
      name,
      el('p', { class: 'crew-card__skill' }),
      foot,
    ),
  );
  dressCard(card, token, gear, onWear);
  return card;
}

/** Shows what a player brings to their seat; `onWear` makes it a button, for the player whose things these are. */
export function dressCard(card: HTMLElement, token: TokenId, gear: Gear = {}, onWear?: () => void): void {
  const look = { token, gear };
  const who = characterOf(look);
  const skill = skillOf(look);
  card.style.setProperty('--pc', TOKEN_COLOR[token]);
  const pic = card.querySelector<HTMLImageElement>('.crew-card__pic')!;
  pic.src = outfitUrl(who, gear.grade)!;
  pic.classList.toggle('is-hero', !!gear.hero);
  pic.classList.toggle('is-legend', gear.grade === 'legend');
  card.querySelector('.crew-card__skill')!.replaceChildren(el('b', {}, `${SKILL_ICON[skill]} ${SKILL_TEXT[skill].title}`), el('span', {}, SKILL_TEXT[skill].text));
  card.querySelector('.crew-card__gear')?.remove();
  if (!onWear && !gear.grade && !gear.die) return;
  const tags = [gear.grade ? el('span', { class: 'grade-tag', 'data-grade': gear.grade }, GRADE_NAME[gear.grade]) : onWear ? el('span', { class: 'grade-tag' }, say('Cards & dice')) : null, onWear || gear.die ? diePicture(gear.die ?? 'ivory') : null];
  const badge = onWear ? el('button', { class: 'crew-card__gear', type: 'button', 'aria-label': say('Choose your card and die') }, ...tags) : el('span', { class: 'crew-card__gear' }, ...tags);
  if (onWear) badge.addEventListener('click', onWear);
  card.querySelector('.crew-card__art')!.append(badge);
}

/** The page the setup screen and the lobby share: an island to sail to, a way back, and the game's name. */
export function crewPage(theme: Theme, mood: Mood, back: HTMLElement, ...content: (HTMLElement | null)[]): HTMLElement {
  return el(
    'main',
    { class: 'screen play' },
    el('div', { class: 'play__bg', 'data-mood': mood, 'aria-hidden': 'true' }, backdrop(theme, mood)),
    el('div', { class: 'play__page' }, el('header', { class: 'play__top' }, back, wordmark('sm')), ...content),
  );
}
