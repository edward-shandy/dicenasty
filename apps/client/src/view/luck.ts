import { DICE, LUCK_TEXT, characterOf } from '@dicenasty/engine';
import type { GameEvent, Player } from '@dicenasty/engine';
import { luckEffect } from '../format';
import { diePicture, outfitUrl } from './card';
import { el } from './dom';

type Lucky = Extract<GameEvent, { type: 'LUCK' }>;

export const luckTitle = (e: Lucky, player: Player): string => (e.luck === 'DIE' ? DICE[player.gear?.die ?? 'ivory'].luckTitle : LUCK_TEXT[e.luck].title);

/** Luck strikes: the character bursts across the screen on a slanted ribbon in their own colours. */
export function luckBanner(e: Lucky, player: Player): HTMLElement {
  const who = characterOf(player);
  const die = player.gear?.die ?? 'ivory';
  const url = outfitUrl(who, player.gear?.grade);
  const title = luckTitle(e, player);
  return el(
    'div',
    { class: 'luck', role: 'status', 'data-who': e.luck === 'DIE' ? `die-${die}` : who },
    el('i', { class: 'luck__band', 'aria-hidden': 'true' }),
    e.luck === 'DIE' ? diePicture(die, { class: 'luck__die' }) : el('img', { class: ['luck__who', player.gear?.hero && 'is-hero'], src: url!, alt: '' }),
    el('span', { class: 'luck__text' }, el('b', { style: `--n:${title.length}` }, `${title.toUpperCase()}!`), el('span', {}, `${player.name} · ${luckEffect(e)}`)),
  );
}
