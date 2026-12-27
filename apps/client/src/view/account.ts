import { NAME_MAX, levelOf, showProfileCode } from '@dicenasty/room';
import type { Profile } from '@dicenasty/room';
import { sound } from '../audio/sound';
import { goToGoogle, googleOffered, insideAnApp } from '../net/google';
import type { Ticket } from '../net/google';
import { ProfileFailure, failureText, wallet } from '../net/profile';
import { amount, coin } from './card';
import { el } from './dom';
import { say } from '../i18n';
import { nickname, setNickname } from '../nickname';

/** Google's own mark, in the colours it asks for. */
const G_MARK =
  '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';

/** The way to Google, or null where there is none. */
export function googleButton(): HTMLButtonElement | null {
  if (!googleOffered()) return null;
  const mark = el('span', { class: 'google__mark' });
  mark.innerHTML = G_MARK;
  const b = el('button', { class: 'google', type: 'button' }, mark, el('span', {}, say('Continue with Google')));
  b.addEventListener('click', () => (insideAnApp() ? openElsewhere() : goToGoogle()));
  return b;
}

const button = (label: string, kind: string, run: () => void): HTMLButtonElement => {
  const b = el('button', { class: ['btn', kind], type: 'button' }, label);
  b.addEventListener('click', run);
  return b;
};

/** Takes away whatever note is up. */
export const closeNote = (): void => document.querySelector('.shop__sheet--top')?.remove();

/** One note over everything else; `stay` when only its buttons close it. */
export function note(title: string, stay: boolean, ...children: (HTMLElement | null)[]): () => void {
  closeNote();
  const sheet = el('div', { class: 'shop__sheet shop__sheet--top code', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabindex: -1 }, el('div', { class: 'shop__sheetbody' }, el('h2', {}, title), ...children));
  const close = () => sheet.remove();
  if (!stay) {
    sheet.addEventListener('click', (e) => e.target === sheet && close());
    sheet.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      close();
    });
  }
  document.body.append(sheet);
  sheet.focus({ preventScroll: true });
  return close;
}

function openElsewhere(): void {
  const close = note(
    say('Open it in your browser'),
    false,
    el('p', {}, say("Google doesn't allow signing in from inside another app. Open this page in Safari or Chrome from the app's menu, then try again.")),
    el('p', {}, say('What you have on this page stays here, so copy your recovery code first: Cards, then "Save or restore my things".')),
    el('div', { class: 'reveal__buttons' }, button(say('GOT IT'), '', () => close())),
  );
}

/** What someone has, in one line. */
function belongings(p: Profile): HTMLElement {
  const cards = Object.keys(p.cards).length;
  const dice = p.dice.length;
  return el('span', { class: 'keep__what' }, p.name ? el('b', { class: 'keep__name' }, p.name) : null, el('b', { class: 'num' }, coin(), amount(p.coins)), `${say`Lv. ${levelOf(p.exp).level}`} · ${say`Cards: ${cards} · Dice: ${dice}`}`);
}

/** Finishes a sign-in: the player gets their things, or picks between two sets of them. */
export async function finishSignIn(ticket: Ticket | null): Promise<void> {
  if (!ticket) {
    const close = note(say('Not signed in'), false, el('p', {}, say('The sign-in was stopped or took too long. Nothing has changed.')), el('div', { class: 'reveal__buttons' }, googleButton(), button(say('CLOSE'), 'btn--ghost', () => close())));
    return;
  }
  const attempt = async (keep?: 'account' | 'device'): Promise<void> => {
    note(say('One moment…'), true, el('p', {}, say('Getting your things from the game server.')));
    try {
      const reply = await wallet.signIn(ticket, keep);
      if ('choose' in reply) return ask(reply.choose);
      sound.play('salary');
      const back = reply.as === 'back';
      const close = note(
        back ? say('Welcome back!') : say('Saved!'),
        false,
        el('p', {}, back ? say('This is what your Google account has. It is on this device now too.') : say('Your coins, cards and dice now belong to your Google account. Sign in on any phone to get them back.')),
        el('div', { class: 'keep__one' }, belongings(reply.profile)),
        reply.left ? el('p', {}, say("The other set isn't gone. This code still opens it: "), el('b', { class: 'num keep__code' }, showProfileCode(reply.left))) : null,
        el('div', { class: 'reveal__buttons' }, button(say('GREAT'), '', () => close())),
      );
    } catch (err) {
      // Google's answer works once and not for long; after that only a new one helps.
      const stale = err instanceof ProfileFailure && err.code === 'not-google';
      const close = note(say('Not signed in'), false, el('p', {}, failureText(err)), el('div', { class: 'reveal__buttons' }, stale ? googleButton() : button(say('TRY AGAIN'), '', () => void attempt(keep)), button(say('CLOSE'), 'btn--ghost', () => close())));
    }
  };
  const ask = ({ account, device }: { account: Profile; device: Profile }) => {
    const option = (keep: 'account' | 'device', label: string, p: Profile) => {
      const b = el('button', { class: 'keep', type: 'button' }, el('b', {}, label), belongings(p));
      b.addEventListener('click', () => void attempt(keep));
      return b;
    };
    const close = note(
      say('Which one is yours?'),
      true,
      el('p', {}, say('Your Google account and this device each have their own things. Pick the set to go on with; they are not added together.')),
      option('account', say('From my Google account'), account),
      option('device', say('From this device'), device),
      el('div', { class: 'reveal__buttons' }, button(say('NOT NOW'), 'btn--ghost', () => close())),
    );
  };
  await attempt();
}

/** The Google part of the sheet about saving: sign in, or what is saved and the way out; `done` runs after that. */
export function googlePart(done: () => void): HTMLElement[] {
  const signIn = googleButton();
  if (!signIn) return [];
  if (!wallet.linked) return [el('p', {}, say('Sign in once, and your coins, cards and dice follow you to any phone. The game gets a number from Google, never your name or address.')), signIn];
  let sure = false;
  const out = button(say('SIGN OUT HERE'), 'btn--small btn--ghost', () => {
    if (sure) {
      out.disabled = true;
      return void wallet.signOut().then(done);
    }
    sure = true;
    out.textContent = say('SURE? SIGN OUT');
  });
  return [el('p', { class: 'keep__safe' }, say('✓ Saved to your Google account')), el('p', {}, say('Signing out leaves everything with your account and starts this device afresh.')), el('div', { class: 'reveal__buttons' }, out)];
}

/** Asks what the player wants to be called; `done` runs once it is saved. */
export function openNickname(done: () => void): void {
  const name = el('input', { type: 'text', maxlength: NAME_MAX, value: nickname(), placeholder: say('Your name'), 'aria-label': say('Nickname'), autocomplete: 'nickname', spellcheck: 'false', enterkeyhint: 'done' });
  const form = el(
    'form',
    { class: 'nick' },
    name,
    el('div', { class: 'reveal__buttons' }, el('button', { class: 'btn', type: 'submit' }, say('SAVE')), button(say('CANCEL'), 'btn--ghost', () => close())),
  );
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    setNickname(name.value);
    close();
    done();
  });
  const close = note(say('Nickname'), false, el('p', {}, say('Used in every match, on this device and online.')), form);
  name.focus({ preventScroll: true });
  name.select();
}
