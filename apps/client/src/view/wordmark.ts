import { el } from './dom';

// Each letter leans and sits a little off the baseline, like dice that just landed.
const LETTERS: [string, number, number][] = [
  ['D', -6, 0],
  ['i', 5, -0.05],
  ['c', -3, 0.03],
  ['e', 6, -0.04],
  ['n', -5, 0.02],
  ['a', 4, -0.05],
  ['s', -6, 0.04],
  ['t', 5, -0.03],
  ['y', -3, 0.02],
];

const CROWN =
  '<svg viewBox="0 0 64 44" aria-hidden="true"><path d="M6 38 2 10l16 12L32 2l14 20 16-12-4 28z" fill="#ffd23f" stroke="#1d2b4f" stroke-width="4" stroke-linejoin="round"/><path d="M8 32h48" stroke="#e0901a" stroke-width="4"/><circle cx="32" cy="22" r="4" fill="#e3001b" stroke="#1d2b4f" stroke-width="2.5"/><circle cx="17" cy="28" r="3" fill="#12a33a" stroke="#1d2b4f" stroke-width="2"/><circle cx="47" cy="28" r="3" fill="#1d3fd8" stroke="#1d2b4f" stroke-width="2"/></svg>';

/** The game's name as a crowned wordmark (dice + dynasty); `size` picks one of four type sizes. */
export function wordmark(size: 'xl' | 'lg' | 'md' | 'sm', tag: 'h1' | 'h2' = 'h1'): HTMLElement {
  const crown = el('span', { class: 'wordmark__crown' });
  crown.innerHTML = CROWN;
  return el(
    tag,
    { class: `wordmark wordmark--${size}`, 'aria-label': 'Dicenasty' },
    crown,
    ...LETTERS.map(([l, r, y], i) => el('span', { class: 'wordmark__l', 'data-l': l, style: `--r:${r}deg;--y:${y}em;--i:${i}`, 'aria-hidden': 'true' }, l)),
  );
}
