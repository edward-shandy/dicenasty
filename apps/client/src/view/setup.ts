import { BOT_LEVELS, type BotLevel, type GameConfig } from '@dicenasty/engine';
import type { Mood, Theme } from '../three/theme';
import { crewCard, crewPage, portrait } from './crew';
import { el } from './dom';
import type { Seat } from './hud';
import { MOOD_NAME, WORLD_NAME } from './voyage';

const DEFAULT_SEATS: (Seat & { on: boolean })[] = [
  { id: 'p1', name: 'Corgi', token: 'corgi', bot: false, on: true },
  { id: 'p2', name: 'Cat', token: 'cat', bot: true, on: true },
  { id: 'p3', name: 'Penguin', token: 'penguin', bot: true, on: true },
  { id: 'p4', name: 'Turtle', token: 'turtle', bot: true, on: true },
];

export interface OnlineSetup {
  create(name: string): void;
  join(code: string, name: string): void;
  /** Shown under the online form, e.g. when a room code didn't exist. */
  error?: string;
  /** Opens the screen on the Online tab. */
  focus?: boolean;
}

const NAME_KEY = 'dicenasty:name';
const LEVEL_KEY = 'dicenasty:bot-level';
const RULES_KEY = 'dicenasty:rules';

/** Optional rules for local games, remembered per browser; both are on unless turned off. */
export function savedRules(): Pick<GameConfig, 'skills' | 'events'> {
  try {
    return { skills: true, events: true, ...JSON.parse(localStorage.getItem(RULES_KEY) ?? '{}') };
  } catch {
    return { skills: true, events: true };
  }
}

const LEVEL_HINT: Record<BotLevel, string> = {
  easy: 'Buys on a whim and rarely takes over. Good for learning.',
  normal: 'Collects colour sets, keeps cash for rent and blocks your wins.',
  hard: 'Plays like Normal and aims its rolls with the ODD / EVEN gauge.',
};

const savedLevel = (): BotLevel => {
  const v = localStorage.getItem(LEVEL_KEY) as BotLevel | null;
  return v && BOT_LEVELS.includes(v) ? v : 'normal';
};

const backButton = (onBack: () => void): HTMLButtonElement => {
  const b = el('button', { class: 'btn btn--small btn--ghost play__back', type: 'button' }, '← Back');
  b.addEventListener('click', onBack);
  return b;
};
export const savedName = (): string => localStorage.getItem(NAME_KEY) ?? '';

/**
 * Start screen, in front of the island the match will be played at (`theme`; null when only the match itself decides).
 * "This device": name the explorers and choose who plays each: a person, a bot, or nobody.
 * "Online": create a room or join one with a friend's code.
 */
export function renderSetup(
  host: HTMLElement,
  previous: Seat[] | null,
  theme: Theme | null,
  mood: Mood,
  onStart: (seats: Seat[]) => void,
  online: OnlineSetup,
  onBack: () => void,
): void {
  const seats = DEFAULT_SEATS.map((d) => {
    const prev = previous?.find((p) => p.id === d.id);
    return prev ? { ...prev, on: true } : { ...d, on: previous ? false : d.on };
  });

  const start = el('button', { class: 'btn play__start', type: 'button' }, 'START GAME');
  const tally = el('p', { class: 'play__tally', 'aria-live': 'polite' });
  const levelRow = el('div', { class: 'play__rule play__rule--level' });
  const syncSeats = () => {
    const bots = seats.filter((s) => s.on && s.bot).length;
    const people = seats.filter((s) => s.on && !s.bot).length;
    const count = (n: number, word: string) => (n ? `${n} ${word}${n > 1 ? 's' : ''}` : null);
    tally.textContent = [count(people, 'player'), count(bots, 'bot')].filter(Boolean).join(' · ');
    levelRow.classList.toggle('is-idle', !bots);
  };

  const cards = seats.map((seat, i) => {
    const name = el('input', { class: 'crew-card__name', type: 'text', value: seat.name, maxlength: 12, 'aria-label': `Player ${i + 1} name`, autocomplete: 'off', spellcheck: 'false' });
    name.addEventListener('focus', () => name.select());
    name.addEventListener('input', () => (seat.name = name.value.trim() || DEFAULT_SEATS[i].name));
    name.addEventListener('blur', () => (name.value = seat.name));
    // A match needs two players, so only the last two seats can stay empty.
    const choices = [
      { label: 'Human', on: true, bot: false },
      { label: 'Bot', on: true, bot: true },
      ...(i < 2 ? [] : [{ label: 'Off', on: false, bot: seat.bot }]),
    ];
    const buttons = choices.map((c) => {
      const b = el('button', { type: 'button' }, c.label);
      b.addEventListener('click', () => {
        seat.on = c.on;
        if (c.on) seat.bot = c.bot;
        sync();
      });
      return b;
    });
    const card = crewCard(seat.token, i + 1, name, el('div', { class: 'segmented', role: 'group', 'aria-label': `Who plays seat ${i + 1}` }, ...buttons));
    const sync = () => {
      buttons.forEach((b, k) => b.setAttribute('aria-pressed', String(choices[k].on === seat.on && (!seat.on || choices[k].bot === seat.bot))));
      card.classList.toggle('is-off', !seat.on);
      name.disabled = !seat.on;
      syncSeats();
    };
    sync();
    return card;
  });

  let level = savedLevel();
  const hint = el('small');
  const levelButtons = BOT_LEVELS.map((l) => {
    const b = el('button', { type: 'button' }, l[0].toUpperCase() + l.slice(1));
    b.addEventListener('click', () => {
      level = l;
      localStorage.setItem(LEVEL_KEY, l);
      syncLevel();
    });
    return b;
  });
  const syncLevel = () => {
    levelButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(BOT_LEVELS[i] === level)));
    hint.textContent = LEVEL_HINT[level];
  };
  syncLevel();
  levelRow.append(el('b', {}, 'Bot level'), el('div', { class: 'segmented', role: 'group', 'aria-label': 'Bot level' }, ...levelButtons), hint);

  const rules = savedRules();
  const crew = el('div', { class: ['crew', !rules.skills && 'crew--no-skills'] }, ...cards);
  const ruleToggle = (key: 'skills' | 'events', label: string, hint: string) => {
    const box = el('input', { type: 'checkbox', role: 'switch' });
    box.checked = !!rules[key];
    box.addEventListener('change', () => {
      rules[key] = box.checked;
      localStorage.setItem(RULES_KEY, JSON.stringify(rules));
      crew.classList.toggle('crew--no-skills', !rules.skills);
    });
    return el('label', { class: 'play__rule' }, el('b', {}, label), box, el('small', {}, hint));
  };

  start.addEventListener('click', () =>
    onStart(seats.filter((s) => s.on).map(({ id, name, token, bot }) => (bot ? { id, name, token, bot, level } : { id, name, token, bot }))),
  );

  const local = el(
    'div',
    { class: 'play__pane', id: 'pane-local', role: 'tabpanel' },
    crew,
    el(
      'div',
      { class: 'play__dock' },
      levelRow,
      ruleToggle('skills', 'Explorer skills', 'Each explorer has a small perk'),
      ruleToggle('events', 'World events', 'A global twist every few rounds'),
      el('div', { class: 'play__go' }, start, tally),
    ),
  );

  const name = el('input', { type: 'text', maxlength: 12, value: savedName(), placeholder: 'Your name', autocomplete: 'nickname' });
  const playerName = () => {
    const value = name.value.trim();
    localStorage.setItem(NAME_KEY, value);
    return value;
  };
  const create = el('button', { class: 'btn', type: 'button' }, 'CREATE A ROOM');
  create.addEventListener('click', () => {
    create.disabled = true;
    online.create(playerName());
  });
  const code = el('input', { class: 'play__code', type: 'text', maxlength: 4, placeholder: 'CODE', 'aria-label': 'Room code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' });
  code.addEventListener('input', () => (code.value = code.value.toUpperCase().replace(/[^A-Z]/g, '')));
  const join = el('form', { class: 'play__join' }, code, el('button', { class: 'btn btn--gold', type: 'submit' }, 'JOIN'));
  join.addEventListener('submit', (e) => {
    e.preventDefault();
    if (code.value.length === 4) online.join(code.value, playerName());
    else code.focus();
  });
  const remote = el(
    'div',
    { class: 'play__pane play__online', id: 'pane-online', role: 'tabpanel' },
    el('div', { class: 'play__crowd', 'aria-hidden': 'true' }, ...DEFAULT_SEATS.map((s) => portrait(s.token))),
    el(
      'div',
      { class: 'play__card' },
      online.error ? el('p', { class: 'play__error', role: 'alert' }, online.error) : null,
      el('label', { class: 'play__field' }, el('span', {}, 'Your name'), name),
      el(
        'div',
        { class: 'play__ways' },
        el('section', {}, el('h2', {}, 'Start a room'), el('p', {}, 'Get a code and invite up to 3 friends. Bots take the empty seats.'), create),
        el('section', {}, el('h2', {}, 'Join a friend'), el('p', {}, 'Type the 4 letters of the room they made.'), join),
      ),
    ),
  );

  const panes = [local, remote];
  const world = el('p', { class: 'play__world' }, 'Next stop: ', el('b', {}, theme ? WORLD_NAME[theme] + MOOD_NAME[mood] : ''));
  const show = (i: number) => {
    panes.forEach((p, j) => (p.hidden = i !== j));
    tabs.forEach((t, j) => t.setAttribute('aria-selected', String(i === j)));
    // Online the server picks the world, when the match starts.
    world.style.visibility = i === 0 && theme ? '' : 'hidden';
    (i === 0 ? start : name.value ? create : name).focus({ preventScroll: true });
  };
  const tabs = ['This device', 'Online'].map((label, i) => {
    const tab = el('button', { type: 'button', role: 'tab', 'aria-controls': panes[i].id }, label);
    tab.addEventListener('click', () => show(i));
    return tab;
  });

  host.replaceChildren(
    crewPage(theme ?? 'nusantara', theme ? mood : 'day', backButton(onBack), el('div', { class: 'play__mode', role: 'tablist', 'aria-label': 'Where to play' }, ...tabs), world, ...panes),
  );
  show(online.focus ? 1 : 0);
}
