import { LANGUAGES, language, say, setLanguage } from '../i18n';
import type { Language } from '../i18n';
import { el } from './dom';
import { ICON } from './icons';

/** A letter of each language, for its badge. Languages have no flags: Spanish alone has twenty countries. */
const BADGE: Record<Language, string> = { en: 'En', id: 'Id', es: 'Es', ja: 'あ', zh: '文' };

/** The language in use on a button, and under it a list of all of them, each in its own words so anyone can find theirs. */
export function languagePicker(label?: string): HTMLElement {
  const globe = el('span', { class: 'lang__globe', 'aria-hidden': 'true' });
  globe.innerHTML = ICON.globe;
  const chevron = el('span', { class: 'lang__chevron', 'aria-hidden': 'true' });
  chevron.innerHTML = ICON.chevron;
  const now = LANGUAGES[language()];
  const toggle = el(
    'button',
    { class: 'lang__now', type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': `${say('Language')}: ${now}` },
    globe,
    label && el('span', { class: 'lang__label' }, label),
    el('b', {}, now),
    chevron,
  );
  const choices = (Object.keys(LANGUAGES) as Language[]).map((code) => {
    const b = el(
      'button',
      { class: 'lang__choice', type: 'button', role: 'menuitemradio', 'aria-checked': String(code === language()), lang: code, 'data-lang': code },
      el('span', { class: 'lang__badge', 'aria-hidden': 'true' }, BADGE[code]),
      el('b', {}, LANGUAGES[code]),
      el('i', { class: 'lang__tick', 'aria-hidden': 'true' }, '✓'),
    );
    b.addEventListener('click', () => (code === language() ? open(false) : setLanguage(code)));
    return b;
  });
  const list = el('div', { class: 'lang__list', role: 'menu', 'aria-label': say('Language'), hidden: true }, ...choices);
  const root = el('div', { class: ['lang', label && 'lang--row'] }, toggle, list);

  const outside = (e: Event) => {
    if (!root.contains(e.target as Node)) open(false);
  };
  const open = (on: boolean) => {
    list.hidden = !on;
    toggle.setAttribute('aria-expanded', String(on));
    if (on) {
      document.addEventListener('pointerdown', outside);
      choices.find((c) => c.dataset.lang === language())?.focus({ preventScroll: true });
      list.scrollIntoView({ block: 'nearest' });
    } else document.removeEventListener('pointerdown', outside);
  };
  toggle.addEventListener('click', () => open(list.hidden));
  root.addEventListener('keydown', (e) => {
    if (list.hidden) return;
    const at = choices.indexOf(document.activeElement as HTMLButtonElement);
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) choices[(at + step + choices.length) % choices.length].focus();
    else if (e.key === 'Escape') {
      open(false);
      toggle.focus();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  });
  return root;
}
