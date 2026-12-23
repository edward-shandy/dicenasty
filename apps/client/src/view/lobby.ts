import type { PlayerId } from '@dicenasty/engine';
import type { RoomView } from '@dicenasty/room';
import type { Voice } from '../net/voice';
import { callMark, lobbyMic } from './mic';
import { crewCard, crewPage } from './crew';
import { el } from './dom';
import { teamRow } from './setup';
import { TEAMS, teamOfSeat } from './teams';

export interface LobbyActions {
  rename(name: string): void;
  setSeats(count: number): void;
  /** Host only: 2v2, or everyone for themselves. */
  setTeams(on: boolean): void;
  /** Host only: abilities off. */
  setClassic(on: boolean): void;
  /** Opens this player's cards and dice. */
  wear(): void;
  /** Moves to another seat; the host can trade places with whoever sits there. */
  sit(seat: PlayerId): void;
  start(): void;
  leave(): void;
}

/** Waiting room: the code to share, who has joined, and the host's seat count and Start button. */
export class Lobby {
  private readonly seatsEl = el('div', { class: 'crew' });
  private readonly controls = el('div', { class: 'play__go lobby__controls' });
  private readonly count = el('div', { class: 'play__rule' });
  private readonly status = el('p', { class: 'lobby__status', 'aria-live': 'polite' });
  private readonly link = el('p', { class: 'lobby__link', hidden: true }, 'Reconnecting…');
  private readonly nameInput: HTMLInputElement;
  private room: RoomView | null = null;
  private readonly cards = new Map<PlayerId, HTMLElement>();

  constructor(
    host: HTMLElement,
    readonly code: string,
    private readonly actions: LobbyActions,
    voice: Voice | null,
  ) {
    this.nameInput = el('input', { class: 'crew-card__name', type: 'text', maxlength: 12, 'aria-label': 'Your name', autocomplete: 'nickname', spellcheck: 'false' });
    this.nameInput.addEventListener('change', () => actions.rename(this.nameInput.value.trim()));
    this.nameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this.nameInput.blur();
    });

    // Phones open the share sheet (WhatsApp, LINE…); elsewhere the link goes to the clipboard.
    const canShare = typeof navigator.share === 'function' && matchMedia('(pointer: coarse)').matches;
    const label = canShare ? 'Invite friends' : 'Copy invite link';
    const copy = el('button', { class: 'btn btn--small btn--ghost', type: 'button' }, label);
    copy.addEventListener('click', async () => {
      const url = new URL(location.href);
      url.search = `?room=${code}`;
      if (canShare) {
        await navigator.share({ title: 'Dicenasty', text: `Join my Dicenasty game! Room ${code}`, url: url.toString() }).catch(() => {});
        return;
      }
      await navigator.clipboard?.writeText(url.toString()).catch(() => {});
      copy.textContent = 'Link copied!';
      setTimeout(() => (copy.textContent = label), 1_600);
    });
    const leave = el('button', { class: 'btn btn--small btn--ghost play__back', type: 'button' }, '← Leave');
    leave.addEventListener('click', () => actions.leave());

    host.replaceChildren(
      crewPage(
        'nusantara',
        'day',
        leave,
        el(
          'div',
          { class: 'lobby__code' },
          el('span', { class: 'lobby__label' }, 'Room code'),
          el('div', { class: 'lobby__letters', 'aria-label': `Room code ${code.split('').join(' ')}` }, ...code.split('').map((c) => el('b', { 'aria-hidden': 'true' }, c))),
          el('div', { class: 'lobby__buttons' }, copy, voice && lobbyMic(voice)),
        ),
        this.link,
        this.seatsEl,
        el('div', { class: 'play__dock play__dock--lobby' }, this.count, this.status, this.controls),
      ),
    );
  }

  setLink(up: boolean): void {
    this.link.hidden = up;
  }

  /** Who is talking in the voice chat; the card itself says who is in it. */
  setCall(call: ReadonlyMap<PlayerId, boolean>): void {
    for (const [id, card] of this.cards) card.classList.toggle('is-talking', !!call.get(id));
  }

  update(room: RoomView, you: PlayerId | null): void {
    const first = !this.room;
    this.room = room;
    const mine = room.seats.find((s) => s.id === you);
    if (mine && document.activeElement !== this.nameInput) this.nameInput.value = mine.name;

    const isHost = !!you && room.host === you;
    const cards = room.seats.map((seat, i) => {
      const inGame = i < room.seatCount;
      const isYou = seat.id === you;
      const chips = [
        seat.id === room.host ? el('span', { class: 'chip chip--host' }, 'HOST') : null,
        isYou ? el('span', { class: 'chip chip--you' }, 'YOU') : null,
        seat.voice === null ? null : callMark(),
        seat.kind === 'human' && !seat.connected ? el('span', { class: 'chip' }, 'offline') : null,
      ];
      const human = seat.kind === 'human';
      const label = isYou ? this.nameInput : el('p', { class: ['crew-card__name', !human && 'crew-card__name--open'] }, human ? seat.name : inGame ? 'Open seat' : 'Not playing');
      if (!human && inGame) chips.push(el('span', { class: 'chip' }, 'A bot fills in'));
      const foot = el('div', { class: 'crew-card__chips' }, ...chips);
      // Who sits where decides the teams, so 2v2 rooms let people change seats.
      if (room.teams && you && !isYou && (!human || isHost)) {
        const move = el('button', { class: 'crew-card__sit', type: 'button' }, human ? '⇄ Swap seats' : 'Sit here');
        move.addEventListener('click', () => this.actions.sit(seat.id));
        foot.append(move);
      }
      const card = crewCard(seat.token, i + 1, label, foot, human ? seat.gear : undefined, isYou ? this.actions.wear : undefined);
      card.classList.toggle('is-off', !inGame);
      card.classList.toggle('is-open', inGame && !human);
      card.classList.toggle('is-you', isYou);
      this.cards.set(seat.id, card);
      return card;
    });
    this.seatsEl.classList.toggle('crew--teams', room.teams);
    this.seatsEl.classList.toggle('crew--no-skills', room.classic);
    this.seatsEl.replaceChildren(...(room.teams ? teamRow(TEAMS.map((t) => cards.filter((_, i) => teamOfSeat(i) === t))) : cards));

    const taken = room.seats.reduce((max, s, i) => (s.kind === 'human' ? i + 1 : max), 0);
    if (isHost) {
      const counts = [2, 3, 4].map((n) => {
        const b = el('button', { type: 'button', 'aria-pressed': String(room.seatCount === n) }, String(n));
        b.disabled = room.teams || n < taken;
        b.addEventListener('click', () => this.actions.setSeats(n));
        return b;
      });
      const start = el('button', { class: 'btn play__start', type: 'button' }, 'START GAME');
      start.addEventListener('click', () => {
        start.disabled = true;
        this.actions.start();
      });
      const modes = [false, true].map((on) => {
        const b = el('button', { type: 'button', 'aria-pressed': String(room.teams === on) }, on ? 'Duo 2v2' : 'Solo');
        b.addEventListener('click', () => this.actions.setTeams(on));
        return b;
      });
      const powers = [false, true].map((off) => {
        const b = el('button', { type: 'button', 'aria-pressed': String(room.classic === off), title: off ? 'Classic: skills, cards and dice do nothing' : 'Skills, cards and dice count' }, off ? 'Classic' : 'On');
        b.addEventListener('click', () => this.actions.setClassic(off));
        return b;
      });
      this.count.replaceChildren(
        el('b', {}, 'Mode'),
        el('div', { class: 'segmented', role: 'group', 'aria-label': 'Game mode' }, ...modes),
        el('b', {}, 'Players'),
        el('div', { class: 'segmented', role: 'group', 'aria-label': 'Number of players' }, ...counts),
        el('b', {}, 'Abilities'),
        el('div', { class: 'segmented', role: 'group', 'aria-label': 'Skills, cards and dice' }, ...powers),
      );
      this.controls.replaceChildren(start);
      this.status.textContent = room.teams ? 'Swap seats to choose who plays with whom. Bots fill the open ones.' : 'Share the code, then start when everyone is in.';
    } else {
      this.count.replaceChildren();
      this.controls.replaceChildren();
      const hostName = room.seats.find((s) => s.id === room.host)?.name;
      this.status.textContent = you ? `${room.classic ? 'Classic match: no abilities. ' : ''}Waiting for ${hostName ?? 'the host'} to start…` : 'The room is full, so you are watching.';
    }
    if (first && mine) this.nameInput.focus();
  }
}
