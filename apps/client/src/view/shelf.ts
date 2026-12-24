import { GRADES } from '@dicenasty/engine';
import type { Grade } from '@dicenasty/engine';
import { GRADE_NAME } from './card';
import { el } from './dom';
import { ICON } from './icons';
import { say } from '../i18n';

/** What the shelves of the shop, cards and dice alike, are asked to show. */
export interface Pick {
  grade: Grade | 'all';
  /** The ones a player has come first. */
  mine: boolean;
}

export const icon = (className: string, svg: string): HTMLElement => {
  const box = el('span', { class: className, 'aria-hidden': 'true' });
  box.innerHTML = svg;
  return box;
};

/** The row of filters above the shelves. */
export function picks(pick: Pick, changed: () => void): HTMLElement {
  const choose = (label: string, on: boolean, set: () => void, grade?: Grade) => {
    const b = el('button', { type: 'button', 'aria-pressed': String(on), 'data-grade': grade ?? null }, label);
    b.addEventListener('click', () => {
      set();
      changed();
    });
    return b;
  };
  return el(
    'div',
    { class: 'picks' },
    el('div', { class: 'picks__set', role: 'group', 'aria-label': say('Grade') }, choose(say('All'), pick.grade === 'all', () => (pick.grade = 'all')), ...[...GRADES].reverse().map((g) => choose(GRADE_NAME[g], pick.grade === g, () => (pick.grade = g), g))),
    el('div', { class: 'picks__set' }, choose(say('Mine first'), pick.mine, () => (pick.mine = !pick.mine))),
  );
}

interface Goods<T> {
  title: string;
  art: string;
  all: readonly T[];
  grade(it: T): Grade;
  mine(it: T): boolean;
  count(mine: number, all: number): string;
  slot(it: T, i: number): HTMLElement;
}

/** One shelf with its heading; none when the filter leaves nothing on it. */
export function shelf<T>(pick: Pick, { title, art, all, grade, mine, count, slot }: Goods<T>): HTMLElement | null {
  const shown = all.filter((it) => pick.grade === 'all' || grade(it) === pick.grade);
  if (!shown.length) return null;
  if (pick.mine) shown.sort((a, b) => Number(mine(b)) - Number(mine(a)));
  return el(
    'section',
    { class: 'shelf' },
    el('header', { class: 'shelf__head' }, icon('shelf__icon', art), el('h3', {}, title), el('small', { class: 'num' }, count(all.filter(mine).length, all.length)), el('i', { class: 'shelf__rule', 'aria-hidden': 'true' })),
    el('div', { class: 'shelf__cards' }, ...shown.map(slot)),
  );
}

export type SlotState = 'used' | 'mine' | 'missing' | HTMLElement;

/** One place on a shelf: the card, and under it whether it is in use, yours, not yours yet, or its price. */
export function slot(attrs: Record<string, string>, i: number, card: HTMLElement, state: SlotState, soon: () => void, open: () => void): HTMLElement {
  const b = el(
    'button',
    { class: ['slot', state === 'used' && 'is-used'], type: 'button', style: `--i:${i}`, ...attrs },
    card,
    state === 'used'
      ? el('span', { class: 'slot__state is-used' }, say('In use ✓'))
      : state === 'mine'
        ? el('span', { class: 'slot__state' }, say('Yours ✓'))
        : state === 'missing'
          ? el('span', { class: 'slot__state is-missing' }, icon('slot__lock', ICON.lock), say('Not yours yet'))
          : state,
  );
  // Pictures of the page behind it are fetched as soon as someone reaches for the card.
  for (const reach of ['pointerenter', 'pointerdown', 'focus']) b.addEventListener(reach, soon, { once: true });
  b.addEventListener('click', open);
  return b;
}
