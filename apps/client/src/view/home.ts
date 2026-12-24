import { wordmark } from './wordmark';
import { BOARD, isCountry } from '@dicenasty/engine';
import { TOKEN_EMOJI } from '../format';
import { el } from './dom';
import { FLAG_URL } from './flags';
import { fullscreenOffered, fullscreenWorks, install, installLabel, installOffered, isFullscreen, onFullscreenChange, onInstallChange, toggleFullscreen } from './fullscreen';
import { ICON } from './icons';
import { wallet } from '../net/profile';
import { googleButton } from './account';
import { amount, coin, diePicture } from './card';
import type { ShopTab } from './shop';
import { LANDMARKS, landmarkUrl } from './landmarks';

export interface HomeActions {
  play(): void;
  online(): void;
  help(): void;
  shop(tab?: ShopTab): void;
}

/** One drifting postcard: the landmark scene, its flag as a stamp, and where it is. */
function postcard(id: string, i: number): HTMLElement {
  const tile = BOARD.find((t) => 'id' in t && t.id === id);
  const flag = tile && isCountry(tile) ? FLAG_URL[tile.flag] : null;
  const mark = LANDMARKS[id];
  return el(
    'figure',
    { class: 'home-card', style: `--tilt:${i % 2 ? 3 : -3}deg`, 'aria-hidden': 'true' },
    el('img', { src: landmarkUrl(id, true), alt: '', loading: 'lazy' }),
    flag ? el('img', { class: 'home-card__stamp', src: flag, alt: '' }) : el('span', { class: 'home-card__stamp home-card__stamp--wonder' }, '★'),
    el('figcaption', {}, mark.place),
  );
}

/** A row of postcards drawn twice, so sliding it by half its width loops without a seam. */
function belt(ids: string[], reverse: boolean): HTMLElement {
  const cards = [...ids, ...ids].map((id, i) => postcard(id, i));
  return el('div', { class: ['home__belt', reverse && 'home__belt--reverse'] }, el('div', { class: 'home__track' }, ...cards));
}

/** Full screen and Add to Home Screen, each shown only where it does something. */
function screenButtons(): HTMLElement[] {
  const chip = (icon: string, run: () => void) => {
    const label = el('span');
    const mark = el('span', { class: 'home-chip__icon' });
    mark.innerHTML = icon;
    const b = el('button', { class: 'home-chip', type: 'button' }, mark, label);
    b.addEventListener('click', run);
    return { b, label };
  };
  const full = chip(ICON.expand, () => void toggleFullscreen());
  const add = chip(ICON.phone, () => void install());
  const sync = () => {
    // Home has been replaced by another screen.
    if (!full.b.isConnected && started) return stop();
    full.b.hidden = !fullscreenOffered() || !fullscreenWorks();
    full.label.textContent = isFullscreen() ? 'Exit full screen' : 'Full screen';
    add.b.hidden = !installOffered();
    add.label.textContent = installLabel();
  };
  let started = false;
  const offs = [onInstallChange(sync), onFullscreenChange(sync)];
  const stop = () => offs.forEach((off) => off());
  sync();
  started = true;
  return [full.b, add.b];
}

const die = (face: number): HTMLElement =>
  el('div', { class: `home-die home-die--${face}`, 'aria-hidden': 'true' }, ...Array.from({ length: face }, () => el('i')));

/** Title screen: travel postcards drift behind the logo; Play, Play online and How to play. */
export function renderHome(host: HTMLElement, actions: HomeActions): void {
  const ids = Object.keys(LANDMARKS);
  const third = Math.ceil(ids.length / 3);

  const play = el('button', { class: 'btn home__btn', type: 'button' }, 'PLAY', el('small', {}, 'on this device · with bots or friends'));
  const online = el('button', { class: 'btn btn--gold home__btn', type: 'button' }, 'PLAY ONLINE', el('small', {}, 'create or join a room'));
  const help = el('button', { class: 'home-chip', type: 'button' }, el('span', { class: 'home-chip__icon' }), el('span', {}, 'How to play'));
  help.firstElementChild!.innerHTML = ICON.help;
  play.addEventListener('click', actions.play);
  online.addEventListener('click', actions.online);
  help.addEventListener('click', actions.help);

  const boats = (['corgi', 'cat', 'penguin', 'turtle'] as const).map((token, i) =>
    el('div', { class: 'home-boat', style: `--i:${i}`, 'aria-hidden': 'true' }, el('span', { class: 'home-boat__rider' }, TOKEN_EMOJI[token]), el('span', { class: 'home-boat__hull' })),
  );

  const stall = (picture: Node, label: string, tab: ShopTab) => {
    const b = el('button', { class: 'home-stall', type: 'button' }, picture, el('span', {}, label));
    b.addEventListener('click', () => actions.shop(tab));
    return b;
  };
  const purse = el('button', { class: 'home__purse shop__pill', type: 'button', 'aria-label': 'Your coins' });
  purse.addEventListener('click', () => actions.shop('pack'));
  const google = googleButton();
  const count = () => {
    // Home has been replaced by another screen.
    if (!purse.isConnected && shown) return off();
    purse.hidden = !wallet.profile;
    // Once it is saved there is nothing left to press; the shop has the way out.
    if (google) google.hidden = wallet.linked;
    purse.replaceChildren(coin(), el('b', { class: 'num' }, amount(wallet.profile?.coins ?? 0)));
  };
  let shown = false;
  const off = wallet.onChange(count);
  count();
  const shelf = el('div', { class: 'home__shelf' }, stall(el('i', { class: 'home-stall__cards', 'aria-hidden': 'true' }, el('i'), el('i')), 'Cards', 'pack'), stall(diePicture('star'), 'Dice', 'dice'));

  host.replaceChildren(
    el(
      'main',
      { class: 'home' },
      purse,
      el('div', { class: 'home__sun', 'aria-hidden': 'true' }),
      el('div', { class: 'home__belts', 'aria-hidden': 'true' }, belt(ids.slice(0, third), false), belt(ids.slice(third, third * 2), true), belt(ids.slice(third * 2), false)),
      el(
        'div',
        { class: 'home__center' },
        el('div', { class: 'home__dice' }, die(5), die(3)),
        wordmark('xl'),
        el('p', { class: 'home__tag' }, 'Roll the dice. Rule the board.'),
        el('div', { class: 'home__actions' }, play, online),
        shelf,
        el('div', { class: 'home__more' }, google, help, ...screenButtons()),
      ),
      el('div', { class: 'home__sea', 'aria-hidden': 'true' }, el('div', { class: 'home__wave home__wave--back' }), ...boats, el('div', { class: 'home__wave home__wave--front' })),
      el('p', { class: 'home__foot' }, '20 countries · 4 Wonders · 2–4 players'),
    ),
  );
  shown = true;
  play.focus({ preventScroll: true });
}
