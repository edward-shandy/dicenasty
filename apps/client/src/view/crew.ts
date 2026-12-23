import { SKILL_OF, SKILL_TEXT, type TokenId } from '@dicenasty/engine';
import { SKILL_ICON, TOKEN_COLOR } from '../format';
import type { Mood, Theme } from '../three/theme';
import { el } from './dom';
import { backdrop } from './voyage';
import { wordmark } from './wordmark';

/** The four explorers as 3D portraits on a clear ground, rendered by tools/blender/voyage/portraits.py. */
const portraits = import.meta.glob<string>('../assets/crew/*.webp', { eager: true, query: '?url', import: 'default' });

export const portrait = (token: TokenId): HTMLElement =>
  el('img', { class: 'crew-card__pic', src: portraits[`../assets/crew/${token}.webp`], alt: '', width: 440, height: 400 });

/** An explorer cheering with a crown on, or down in the dumps; without a pose, the usual portrait. */
export const posed = (token: TokenId, pose?: 'win' | 'lose'): HTMLImageElement =>
  el('img', { src: portraits[`../assets/crew/${token}${pose ? `-${pose}` : ''}.webp`], alt: '', draggable: 'false', decoding: 'async' });

/** One player's card: the explorer, whatever names them, their skill, and a foot with the seat's controls or state. */
export function crewCard(token: TokenId, seat: number, name: HTMLElement, foot: HTMLElement): HTMLElement {
  const skill = SKILL_TEXT[SKILL_OF[token]];
  return el(
    'div',
    { class: 'crew-card', style: `--pc:${TOKEN_COLOR[token]}` },
    el('div', { class: 'crew-card__art', 'aria-hidden': 'true' }, portrait(token), el('b', { class: 'crew-card__seat' }, `P${seat}`)),
    el(
      'div',
      { class: 'crew-card__body' },
      name,
      el('p', { class: 'crew-card__skill' }, el('b', {}, `${SKILL_ICON[SKILL_OF[token]]} ${skill.title}`), el('span', {}, skill.text)),
      foot,
    ),
  );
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
