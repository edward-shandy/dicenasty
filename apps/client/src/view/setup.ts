import { BOT_LEVELS, HERO_IDS } from '@dicenasty/engine';
import { TOKEN_NAME, dealTokens } from '@dicenasty/room';
import type { BotLevel, GameConfig, HeroId } from '@dicenasty/engine';
import type { Mood, Theme } from '../three/theme';
import { wallet } from '../net/profile';
import { cardName } from './card';
import { crewCard, crewPage, dressCard, portrait } from './crew';
import { el } from './dom';
import type { Seat } from './hud';
import { openShop } from './shop';
import { TEAM, TEAMS, swapPartners, teamOfSeat } from './teams';
import { MOOD_NAME, WORLD_NAME } from './voyage';
import { say } from '../i18n';
import { nickname, setNickname } from '../nickname';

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

const LEVEL_KEY = 'dicenasty:bot-level';
const RULES_KEY = 'dicenasty:rules';
const TEAMS_KEY = 'dicenasty:teams';

/** Optional rules for local games, remembered per browser; both are on unless turned off. */
export function savedRules(): Pick<GameConfig, 'skills' | 'events'> {
  try {
    return { skills: true, events: true, ...JSON.parse(localStorage.getItem(RULES_KEY) ?? '{}') };
  } catch {
    return { skills: true, events: true };
  }
}

/** Two teams' cards with VS between them, for the setup screen and the lobby. */
export function teamRow([sun, moon]: HTMLElement[][], ...middle: HTMLElement[]): HTMLElement[] {
  const side = (t: 0 | 1, cards: HTMLElement[]) =>
    el('section', { class: 'team-side', 'data-team': t, 'aria-label': TEAM[t].name }, el('h2', { class: 'team-side__name' }, el('span', { 'aria-hidden': 'true' }, TEAM[t].emblem), ` ${TEAM[t].name}`), el('div', { class: 'team-side__cards' }, ...cards));
  return [side(0, sun), el('div', { class: 'versus' }, el('b', { class: 'versus__vs' }, say('VS')), ...middle), side(1, moon)];
}

const LEVEL_LABEL: Record<BotLevel, string> = { easy: say('Easy'), normal: say('Normal'), hard: say('Hard') };
const LEVEL_HINT: Record<BotLevel, string> = {
  easy: say('Buys on a whim and rarely takes over. Good for learning.'),
  normal: say('Collects colour sets, keeps cash for rent and blocks your wins.'),
  hard: say('Plays like Normal and aims its rolls with the ODD / EVEN gauge.'),
};

const savedLevel = (): BotLevel => {
  const v = localStorage.getItem(LEVEL_KEY) as BotLevel | null;
  return v && BOT_LEVELS.includes(v) ? v : 'normal';
};

const backButton = (onBack: () => void): HTMLButtonElement => {
  const b = el('button', { class: 'btn btn--small btn--ghost play__back', type: 'button' }, say('← Back'));
  b.addEventListener('click', onBack);
  return b;
};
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
  let teams = previous ? previous.some((p) => p.team !== undefined) : localStorage.getItem(TEAMS_KEY) === '1';
  const seats = DEFAULT_SEATS.map((d) => {
    const prev = previous?.find((p) => p.id === d.id);
    // A name that came from the nickname or a hero doesn't stay behind when it is changed or the hero is put away.
    const borrowed = prev?.name === nickname() || HERO_IDS.some((h) => cardName(h, 'mythic') === prev?.name);
    return prev ? { ...prev, ...(borrowed && { name: TOKEN_NAME[prev.token] }), on: true } : { ...d, on: previous ? false : d.on };
  });
  // Playing order: in 2v2 it decides who partners whom, so a rematch keeps the order it had.
  let order = previous && teams ? previous.map((p) => seats.findIndex((s) => s.id === p.id)) : seats.map((_, i) => i);

  const start = el('button', { class: 'btn play__start', type: 'button' }, say('START GAME'));
  const tally = el('p', { class: 'play__tally', 'aria-live': 'polite' });
  const levelRow = el('div', { class: 'play__rule play__rule--level' });
  let ready = false;
  const syncSeats = () => {
    const bots = seats.filter((s) => s.on && s.bot).length;
    const people = seats.filter((s) => s.on && !s.bot).length;
    tally.textContent = [people && (people > 1 ? say`${people} players` : say`${people} player`), bots && (bots > 1 ? say`${bots} bots` : say`${bots} bot`)].filter(Boolean).join(' · ');
    levelRow.classList.toggle('is-idle', !bots);
    if (ready) dress();
  };

  const updates: (() => void)[] = [];
  const names: HTMLInputElement[] = [];
  let hero: { seat?: number; id?: HeroId } = {};
  /** A seat's name. The player's own seat goes by their nickname, or by their hero's name without one. */
  const called = (i: number): string => {
    if (i !== hero.seat || seats[i].name !== TOKEN_NAME[seats[i].token]) return seats[i].name;
    return nickname() || (hero.id ? cardName(hero.id, 'mythic') : seats[i].name);
  };
  /** The first person in playing order uses this browser's card and die, sits as the explorer on that card, and can change them here. */
  const dress = () => {
    const owner = order.find((i) => seats[i].on && !seats[i].bot);
    dealTokens(seats.map((_, i) => (i === owner ? wallet.token : undefined))).forEach((token, i) => {
      if (seats[i].name === TOKEN_NAME[seats[i].token]) seats[i].name = TOKEN_NAME[token];
      seats[i].token = token;
    });
    hero = { seat: owner, id: owner === undefined ? undefined : wallet.gear(seats[owner].token)?.hero };
    names.forEach((n, i) => {
      if (document.activeElement !== n) n.value = called(i);
    });
    seats.forEach((s, i) => dressCard(cards[i], s.token, i === owner ? wallet.gear(s.token) : undefined, i === owner ? () => openShop('cards') : undefined));
  };
  const cards = seats.map((seat, i) => {
    const name = el('input', { class: 'crew-card__name', type: 'text', value: seat.name, maxlength: 12, 'aria-label': say`Player ${i + 1} name`, autocomplete: 'off', spellcheck: 'false' });
    name.addEventListener('focus', () => name.select());
    name.addEventListener('input', () => {
      const own = i === hero.seat;
      if (own) setNickname(name.value);
      seat.name = (!own && name.value.trim()) || TOKEN_NAME[seat.token];
    });
    name.addEventListener('blur', () => (name.value = called(i)));
    names.push(name);
    // A match needs two players, so only the last two seats can stay empty.
    const choices = [
      { label: say('Human'), on: true, bot: false },
      { label: say('Bot'), on: true, bot: true },
      ...(i < 2 ? [] : [{ label: say('Off'), on: false, bot: seat.bot }]),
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
    const card = crewCard(seat.token, i + 1, name, el('div', { class: 'segmented', role: 'group', 'aria-label': say`Who plays seat ${i + 1}` }, ...buttons));
    const sync = () => {
      buttons.forEach((b, k) => b.setAttribute('aria-pressed', String(choices[k].on === seat.on && (!seat.on || choices[k].bot === seat.bot))));
      card.classList.toggle('is-off', !seat.on);
      // Two against two takes everyone.
      if (choices[2]) buttons[2].hidden = teams;
      name.disabled = !seat.on;
      syncSeats();
    };
    updates.push(sync);
    sync();
    return card;
  });

  let level = savedLevel();
  const hint = el('small');
  const levelButtons = BOT_LEVELS.map((l) => {
    const b = el('button', { type: 'button' }, LEVEL_LABEL[l]);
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
  levelRow.append(el('b', {}, say('Bot level')), el('div', { class: 'segmented', role: 'group', 'aria-label': say('Bot level') }, ...levelButtons), hint);

  const rules = savedRules();
  const crew = el('div', { class: 'crew' });
  const swap = el('button', { class: 'versus__swap', type: 'button' }, el('span', { 'aria-hidden': 'true' }, '⇄'), say('Swap partners'));
  swap.addEventListener('click', () => {
    order = swapPartners(order);
    layOut();
    swap.focus({ preventScroll: true });
  });
  /** One row of four, or two teams of two facing each other. */
  const layOut = () => {
    crew.className = ['crew', teams && 'crew--teams', !rules.skills && 'crew--no-skills'].filter(Boolean).join(' ');
    if (!teams) order = seats.map((_, i) => i);
    order.forEach((s, place) => (cards[s].querySelector('.crew-card__seat')!.textContent = `P${place + 1}`));
    if (teams) crew.replaceChildren(...teamRow(TEAMS.map((t) => order.filter((_, place) => teamOfSeat(place) === t).map((s) => cards[s])), swap));
    else crew.replaceChildren(...cards);
    dress();
  };
  const formats = [
    { label: say('Solo'), icon: '👑', hint: say('Everyone for themselves. Only one takes the crown.'), teams: false },
    { label: say('Duo'), icon: '🤝', hint: say('2 vs 2. Partners share colour sets, Wonders and the win.'), teams: true },
  ];
  const formatHint = el('small', { 'aria-live': 'polite' });
  const formatButtons = formats.map((f) => {
    const b = el('button', { type: 'button' }, el('span', { 'aria-hidden': 'true' }, f.icon), ` ${f.label}`);
    b.addEventListener('click', () => setFormat(f.teams));
    return b;
  });
  const setFormat = (on: boolean) => {
    teams = on;
    localStorage.setItem(TEAMS_KEY, on ? '1' : '0');
    if (on) for (const s of seats) s.on = true;
    formatButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(formats[i].teams === on)));
    formatHint.textContent = formats[Number(on)].hint;
    layOut();
    updates.forEach((run) => run());
  };
  ready = true;
  setFormat(teams);
  const off = wallet.onChange(() => (crew.isConnected ? dress() : off()));
  const ruleToggle = (key: 'skills' | 'events', label: string, hint: string) => {
    const box = el('input', { type: 'checkbox', role: 'switch' });
    box.checked = !!rules[key];
    box.addEventListener('change', () => {
      rules[key] = box.checked;
      localStorage.setItem(RULES_KEY, JSON.stringify(rules));
      layOut();
    });
    return el('label', { class: 'play__rule' }, el('b', {}, label), box, el('small', {}, hint));
  };

  start.addEventListener('click', () =>
    onStart(
      order
        .map((i) => ({ ...seats[i], name: called(i) }))
        .filter((s) => s.on)
        .map(({ id, name, token, bot }, place) => ({ id, name, token, bot, ...(bot && { level }), ...(teams && { team: teamOfSeat(place) }) })),
    ),
  );

  const local = el(
    'div',
    { class: 'play__pane', id: 'pane-local', role: 'tabpanel' },
    el('div', { class: 'play__format' }, el('div', { class: 'play__formats', role: 'group', 'aria-label': say('Game mode') }, ...formatButtons), formatHint),
    crew,
    el(
      'div',
      { class: 'play__dock' },
      levelRow,
      ruleToggle('skills', say('Abilities'), say('Skills, cards and dice. Off is Classic')),
      ruleToggle('events', say('World events'), say('A global twist every few rounds')),
      el('div', { class: 'play__go' }, start, tally),
    ),
  );

  const name = el('input', { type: 'text', maxlength: 12, value: nickname(), placeholder: say('Your name'), autocomplete: 'nickname' });
  const playerName = () => {
    // Untouched, it may be older than the one that came with the profile since.
    if (name.value !== name.defaultValue) setNickname(name.value);
    return nickname();
  };
  const create = el('button', { class: 'btn', type: 'button' }, say('CREATE A ROOM'));
  create.addEventListener('click', () => {
    create.disabled = true;
    online.create(playerName());
  });
  const code = el('input', { class: 'play__code', type: 'text', maxlength: 4, placeholder: say('CODE'), 'aria-label': say('Room code'), autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' });
  code.addEventListener('input', () => (code.value = code.value.toUpperCase().replace(/[^A-Z]/g, '')));
  const join = el('form', { class: 'play__join' }, code, el('button', { class: 'btn btn--gold', type: 'submit' }, say('JOIN')));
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
      el('label', { class: 'play__field' }, el('span', {}, say('Your name')), name),
      el(
        'div',
        { class: 'play__ways' },
        el('section', {}, el('h2', {}, say('Start a room')), el('p', {}, say('Get a code and invite up to 3 friends. Bots take the empty seats.')), create),
        el('section', {}, el('h2', {}, say('Join a friend')), el('p', {}, say('Type the 4 letters of the room they made.')), join),
      ),
    ),
  );

  const panes = [local, remote];
  const world = el('p', { class: 'play__world' }, say('Next stop: '), el('b', {}, theme ? WORLD_NAME[theme] + MOOD_NAME[mood] : ''));
  const show = (i: number) => {
    panes.forEach((p, j) => (p.hidden = i !== j));
    tabs.forEach((t, j) => t.setAttribute('aria-selected', String(i === j)));
    // Online the server picks the world, when the match starts.
    world.style.visibility = i === 0 && theme ? '' : 'hidden';
    (i === 0 ? start : name.value ? create : name).focus({ preventScroll: true });
  };
  const tabs = [say('This device'), say('Online')].map((label, i) => {
    const tab = el('button', { type: 'button', role: 'tab', 'aria-controls': panes[i].id }, label);
    tab.addEventListener('click', () => show(i));
    return tab;
  });

  host.replaceChildren(
    crewPage(theme ?? 'nusantara', theme ? mood : 'day', backButton(onBack), el('div', { class: 'play__mode', role: 'tablist', 'aria-label': say('Where to play') }, ...tabs), world, ...panes),
  );
  show(online.focus ? 1 : 0);
}
