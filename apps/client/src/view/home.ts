import type { Mood, Theme } from '../three/theme';
import { wallet } from '../net/profile';
import { googleButton } from './account';
import { el } from './dom';
import { languagePicker } from './language';
import { seascape } from './voyage';
import { wordmark } from './wordmark';
import { say } from '../i18n';

/** Title screen: the crew off to an island, the game's name and one button. Everything else waits in the hub. */
export function renderHome(host: HTMLElement, theme: Theme, mood: Mood, start: () => void): void {
  const go = el('button', { class: 'btn btn--gold home__start', type: 'button' }, say('START'));
  go.addEventListener('click', start);

  const google = googleButton();
  const note = el('p', { class: 'home__note' });
  const sync = () => {
    // Another screen has taken over.
    if (shown && !go.isConnected) return off();
    if (google) google.hidden = wallet.linked;
    note.textContent = wallet.linked ? say('✓ Saved to your Google account') : say('No sign-in needed to play');
  };
  let shown = false;
  const off = wallet.onChange(sync);
  sync();

  const sea = seascape(theme, mood);
  const scene = el('div', { class: 'voyage voyage--still', 'data-theme': theme, 'data-mood': mood }, sea.stage, sea.air);
  void sea.ready.then(() => scene.classList.add('voyage--open', 'voyage--painted'));

  host.replaceChildren(
    el(
      'main',
      { class: 'home' },
      scene,
      el('div', { class: 'home__lang' }, languagePicker()),
      el('header', { class: 'home__title' }, wordmark('xl'), el('p', { class: 'home__tag' }, say('Roll the dice. Rule the board.'))),
      el('div', { class: 'home__go' }, go, google, note),
    ),
  );
  shown = true;
  go.focus({ preventScroll: true });
}
