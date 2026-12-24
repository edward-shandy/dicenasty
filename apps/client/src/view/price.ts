import { amount } from './card';
import { el } from './dom';
import { say } from '../i18n';

/** How long a buy button waits for the second tap that confirms it. */
const SURE_MS = 3_500;

export const button = (label: string | Node[], kind: string, run: () => void, disabled = false): HTMLButtonElement => {
  const b = el('button', { class: ['btn', kind], type: 'button' }, ...[label].flat());
  b.disabled = disabled;
  b.addEventListener('click', run);
  return b;
};

/** A price that asks once more before it takes the money; `word` goes before it. */
export function priceButton(price: number, money: () => HTMLElement, have: number, buy: () => void, word = ''): HTMLButtonElement {
  const label = () => [...(word ? [el('span', {}, word)] : []), money(), document.createTextNode(amount(price))];
  let sure = 0;
  const b = button(label(), 'btn--small shop__buy', () => {
    if (sure) {
      clearTimeout(sure);
      return buy();
    }
    b.replaceChildren(word ? say('Sure?') : say('Buy it?'));
    b.classList.add('is-sure');
    sure = window.setTimeout(() => {
      sure = 0;
      b.classList.remove('is-sure');
      b.replaceChildren(...label());
    }, SURE_MS);
  }, have < price);
  b.title = have < price ? say`${amount(price - have)} more to go` : '';
  return b;
}
