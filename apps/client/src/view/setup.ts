import { wordmark } from './wordmark';
import { BOT_LEVELS, SKILL_OF, SKILL_TEXT, type BotLevel, type GameConfig } from '@dicenasty/engine';
import { SKILL_ICON } from '../format';
import { TOKEN_COLOR, TOKEN_EMOJI } from '../format';
import { el } from './dom';
import type { Seat } from './hud';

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
  const b = el('button', { class: 'btn btn--small btn--ghost setup__back', type: 'button' }, '← Back');
  b.addEventListener('click', onBack);
  return b;
};
export const savedName = (): string => localStorage.getItem(NAME_KEY) ?? '';

/**
 * Start screen. "This device": pick 2–4 seats, name them, and choose human or bot for each.
 * "Online": create a room or join one with a friend's code.
 */
export function renderSetup(host: HTMLElement, previous: Seat[] | null, onStart: (seats: Seat[]) => void, online?: OnlineSetup, onBack?: () => void): void {
  const seats = DEFAULT_SEATS.map((d) => {
    const prev = previous?.find((p) => p.id === d.id);
    return prev ? { ...prev, on: true } : { ...d, on: previous ? false : d.on };
  });

  const rows = seats.map((seat, i) => {
    const toggle = el('input', { type: 'checkbox', 'aria-label': `Seat ${i + 1} plays` });
    toggle.checked = seat.on;
    toggle.disabled = i < 2;
    const name = el('input', { type: 'text', value: seat.name, maxlength: 12, 'aria-label': `Seat ${i + 1} name` });
    const human = el('button', { type: 'button' }, 'Human');
    const bot = el('button', { type: 'button' }, 'Bot');
    const row = el(
      'div',
      { class: 'seat', style: `--pc:${TOKEN_COLOR[seat.token]}` },
      toggle,
      el('div', { class: 'player__avatar', 'aria-hidden': 'true' }, TOKEN_EMOJI[seat.token]),
      el('div', { class: 'seat__who' }, name, el('span', { class: 'seat__skill', title: SKILL_TEXT[SKILL_OF[seat.token]].text }, `${SKILL_ICON[SKILL_OF[seat.token]]} ${SKILL_TEXT[SKILL_OF[seat.token]].title}`)),
      el('div', { class: 'segmented', role: 'group', 'aria-label': `Seat ${i + 1} controller` }, human, bot),
    );
    const sync = () => {
      human.setAttribute('aria-pressed', String(!seat.bot));
      bot.setAttribute('aria-pressed', String(seat.bot));
      row.classList.toggle('is-off', !seat.on);
    };
    toggle.addEventListener('change', () => {
      seat.on = toggle.checked;
      sync();
    });
    name.addEventListener('input', () => (seat.name = name.value.trim() || DEFAULT_SEATS[i].name));
    human.addEventListener('click', () => {
      seat.bot = false;
      sync();
    });
    bot.addEventListener('click', () => {
      seat.bot = true;
      sync();
    });
    sync();
    return row;
  });

  let level = savedLevel();
  const hint = el('p', { class: 'setup__hint' });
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
  const levelRow = el(
    'div',
    { class: 'setup__level' },
    el('span', { class: 'setup__label' }, 'Bot level'),
    el('div', { class: 'segmented', role: 'group', 'aria-label': 'Bot level' }, ...levelButtons),
    hint,
  );

  const rules = savedRules();
  const ruleToggle = (key: 'skills' | 'events', label: string, hint: string) => {
    const box = el('input', { type: 'checkbox' });
    box.checked = rules[key];
    box.addEventListener('change', () => {
      rules[key] = box.checked;
      localStorage.setItem(RULES_KEY, JSON.stringify(rules));
      host.querySelector('.seats')?.classList.toggle('no-skills', !rules.skills);
    });
    return el('label', { class: 'setup__rule' }, box, el('span', {}, el('b', {}, label), el('small', {}, hint)));
  };
  const rulesRow = el(
    'div',
    { class: 'setup__rules' },
    ruleToggle('skills', 'Explorer skills', 'Each token has a small perk'),
    ruleToggle('events', 'World events', 'A global twist every few rounds'),
  );

  const start = el('button', { class: 'btn setup__start', type: 'button' }, 'START GAME');
  start.addEventListener('click', () =>
    onStart(seats.filter((s) => s.on).map(({ id, name, token, bot }) => (bot ? { id, name, token, bot, level } : { id, name, token, bot }))),
  );

  const local = el('div', { class: 'setup__pane', id: 'pane-local', role: 'tabpanel' }, el('div', { class: ['seats', !rules.skills && 'no-skills'] }, ...rows), levelRow, rulesRow, start);
  const panes: HTMLElement[] = [local];
  const tabs: HTMLButtonElement[] = [];
  let show: ((i: number) => void) | null = null;
  if (online) {
    const name = el('input', { type: 'text', maxlength: 12, value: savedName(), placeholder: 'Your name', 'aria-label': 'Your name', autocomplete: 'nickname' });
    const playerName = () => {
      const value = name.value.trim();
      localStorage.setItem(NAME_KEY, value);
      return value;
    };
    const create = el('button', { class: 'btn setup__start', type: 'button' }, 'CREATE A ROOM');
    create.addEventListener('click', () => {
      create.disabled = true;
      online.create(playerName());
    });
    const code = el('input', { type: 'text', maxlength: 4, placeholder: 'CODE', 'aria-label': 'Room code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' });
    code.addEventListener('input', () => (code.value = code.value.toUpperCase().replace(/[^A-Z]/g, '')));
    const join = el('form', { class: 'setup__join' }, code, el('button', { class: 'btn btn--gold', type: 'submit' }, 'JOIN'));
    join.addEventListener('submit', (e) => {
      e.preventDefault();
      if (code.value.length === 4) online.join(code.value, playerName());
      else code.focus();
    });
    panes.push(
      el(
        'div',
        { class: 'setup__pane setup__online', id: 'pane-online', role: 'tabpanel' },
        el('label', { class: 'setup__field' }, el('span', {}, 'Your name'), name),
        create,
        el('p', { class: 'setup__or' }, "or join a friend's room"),
        join,
        online.error ? el('p', { class: 'setup__error', role: 'alert' }, online.error) : null,
      ),
    );
    show = (i: number) => {
      panes.forEach((p, j) => (p.hidden = i !== j));
      tabs.forEach((t, j) => t.setAttribute('aria-selected', String(i === j)));
      (i === 0 ? start : name.value ? create : name).focus();
    };
    ['This device', 'Online'].forEach((label, i) => {
      const tab = el('button', { type: 'button', role: 'tab', 'aria-controls': panes[i].id }, label);
      tab.addEventListener('click', () => show?.(i));
      tabs.push(tab);
    });
  }

  host.replaceChildren(
    el(
      'main',
      { class: 'screen' },
      el(
        'div',
        { class: 'postcard setup' },
        onBack ? backButton(onBack) : null,
        wordmark('lg'),
        el('p', { class: 'postcard__sub' }, 'Roll the dice. Rule the board. Buy countries, build them up and take over your rivals.'),
        tabs.length ? el('div', { class: 'setup__mode', role: 'tablist', 'aria-label': 'Where to play' }, ...tabs) : null,
        ...panes,
      ),
    ),
  );
  if (show) show(online?.focus ? 1 : 0);
  else start.focus();
}
