import { TOKEN_COLOR, TOKEN_EMOJI } from '../format';
import { el } from './dom';
import type { Seat } from './hud';

const DEFAULT_SEATS: (Seat & { on: boolean })[] = [
  { id: 'p1', name: 'Corgi', token: 'corgi', bot: false, on: true },
  { id: 'p2', name: 'Cat', token: 'cat', bot: true, on: true },
  { id: 'p3', name: 'Penguin', token: 'penguin', bot: true, on: true },
  { id: 'p4', name: 'Turtle', token: 'turtle', bot: true, on: true },
];

/** Start screen: pick 2–4 seats, name them, and choose human or bot for each. */
export function renderSetup(host: HTMLElement, previous: Seat[] | null, onStart: (seats: Seat[]) => void): void {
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
      name,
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

  const start = el('button', { class: 'btn setup__start', type: 'button' }, 'START GAME');
  start.addEventListener('click', () => onStart(seats.filter((s) => s.on).map(({ id, name, token, bot }) => ({ id, name, token, bot }))));

  host.replaceChildren(
    el(
      'main',
      { class: 'screen' },
      el(
        'div',
        { class: 'postcard setup' },
        el('h1', { class: 'logo' }, 'Dicenasty'),
        el('p', { class: 'postcard__sub' }, 'Roll the dice. Rule the board. Buy countries, build them up and take over your rivals.'),
        el('div', { class: 'seats' }, ...rows),
        start,
      ),
    ),
  );
  start.focus();
}
