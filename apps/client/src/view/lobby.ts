import type { PlayerId } from '@dicenasty/engine';
import type { RoomView } from '@dicenasty/room';
import type { Heard, Voice } from '../net/voice';
import { ICON, art } from './icons';
import { callMark, lobbyMic, showHeard } from './mic';
import { crewCard, crewPage } from './crew';
import { el } from './dom';
import { teamRow } from './setup';
import { TEAMS, teamOfSeat } from './teams';
import { say } from '../i18n';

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
  /** To the hub for a while; the seat stays theirs. */
  hub(): void;
  leave(): void;
}

/** Waiting room: the code to share, who has joined, and the host's seat count and Start button. */
export class Lobby {
  private readonly seatsEl = el('div', { class: 'crew' });
  private readonly controls = el('div', { class: 'play__go lobby__controls' });
  private readonly count = el('div', { class: 'play__rule' });
  private readonly status = el('p', { class: 'lobby__status', 'aria-live': 'polite' });
  private readonly link = el('p', { class: 'lobby__link', hidden: true }, say('Reconnecting…'));
  private readonly nameInput: HTMLInputElement;
  private room: RoomView | null = null;
  private readonly cards = new Map<PlayerId, HTMLElement>();

  constructor(
    host: HTMLElement,
    readonly code: string,
    private readonly actions: LobbyActions,
    voice: Voice | null,
    /** Back from the hub, so the name needn't be asked again. */
    private readonly back = false,
  ) {
    this.nameInput = el('input', { class: 'crew-card__name', type: 'text', maxlength: 12, 'aria-label': say('Your name'), autocomplete: 'nickname', spellcheck: 'false' });
    this.nameInput.addEventListener('change', () => actions.rename(this.nameInput.value.trim()));
    this.nameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this.nameInput.blur();
    });

    // Phones open the share sheet (WhatsApp, LINE…); elsewhere the link goes to the clipboard.
    const canShare = typeof navigator.share === 'function' && matchMedia('(pointer: coarse)').matches;
    const label = canShare ? say('Invite friends') : say('Copy invite link');
    const copy = el('button', { class: 'btn btn--small btn--ghost', type: 'button' }, label);
    copy.addEventListener('click', async () => {
      const url = new URL(location.href);
      url.search = `?room=${code}`;
      if (canShare) {
        await navigator.share({ title: 'Dicenasty', text: say`Join my Dicenasty game! Room ${code}`, url: url.toString() }).catch(() => {});
        return;
      }
      await navigator.clipboard?.writeText(url.toString()).catch(() => {});
      copy.textContent = say('Link copied!');
      setTimeout(() => (copy.textContent = label), 1_600);
    });
    const leave = el('button', { class: 'btn btn--small btn--ghost', type: 'button' }, say('← Leave'));
    leave.addEventListener('click', () => actions.leave());
    const hub = el('button', { class: 'btn btn--small btn--ghost lobby__home', type: 'button', title: say('To the lobby; you keep your seat'), 'aria-label': say('To the lobby; you keep your seat') }, art('lobby__homeicon', ICON.home), el('span', {}, say('Lobby')));
    hub.addEventListener('click', () => actions.hub());

    host.replaceChildren(
      crewPage(
        'nusantara',
        'day',
        el('div', { class: 'play__back lobby__ways' }, leave, hub),
        el(
          'div',
          { class: 'lobby__code' },
          el('span', { class: 'lobby__label' }, say('Room code')),
          el('div', { class: 'lobby__letters', 'aria-label': say`Room code ${code.split('').join(' ')}` }, ...code.split('').map((c) => el('b', { 'aria-hidden': 'true' }, c))),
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

  /** Who is talking in the voice chat and whose microphone is off; the card itself says who is in it. */
  setCall(call: ReadonlyMap<PlayerId, Heard>): void {
    for (const [id, card] of this.cards) {
      const heard = call.get(id);
      const mark = card.querySelector<HTMLElement>('.call-mark');
      card.classList.toggle('is-talking', heard === 'talking');
      if (mark && heard) showHeard(mark, heard);
    }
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
        seat.id === room.host ? el('span', { class: 'chip chip--host' }, say('HOST')) : null,
        isYou ? el('span', { class: 'chip chip--you' }, say('YOU')) : null,
        seat.voice === null ? null : callMark(),
        seat.kind === 'human' && !seat.connected ? el('span', { class: 'chip' }, 'offline') : null,
      ];
      const human = seat.kind === 'human';
      const label = isYou ? this.nameInput : el('p', { class: ['crew-card__name', !human && 'crew-card__name--open'] }, human ? seat.name : inGame ? say('Open seat') : say('Not playing'));
      if (!human && inGame) chips.push(el('span', { class: 'chip' }, say('A bot fills in')));
      const foot = el('div', { class: 'crew-card__chips' }, ...chips);
      // Who sits where decides the teams, so 2v2 rooms let people change seats.
      if (room.teams && you && !isYou && (!human || isHost)) {
        const move = el('button', { class: 'crew-card__sit', type: 'button' }, human ? say('⇄ Swap seats') : say('Sit here'));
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
      const start = el('button', { class: 'btn play__start', type: 'button' }, say('START GAME'));
      start.addEventListener('click', () => {
        start.disabled = true;
        this.actions.start();
      });
      const modes = [false, true].map((on) => {
        const b = el('button', { type: 'button', 'aria-pressed': String(room.teams === on) }, on ? say('Duo 2v2') : say('Solo'));
        b.addEventListener('click', () => this.actions.setTeams(on));
        return b;
      });
      const powers = [false, true].map((off) => {
        const b = el('button', { type: 'button', 'aria-pressed': String(room.classic === off), title: off ? say('Classic: skills, cards and dice do nothing') : say('Skills, cards and dice count') }, off ? say('Classic') : say('On'));
        b.addEventListener('click', () => this.actions.setClassic(off));
        return b;
      });
      this.count.replaceChildren(
        el('b', {}, say('Mode')),
        el('div', { class: 'segmented', role: 'group', 'aria-label': say('Game mode') }, ...modes),
        el('b', {}, say('Players')),
        el('div', { class: 'segmented', role: 'group', 'aria-label': say('Number of players') }, ...counts),
        el('b', {}, say('Abilities')),
        el('div', { class: 'segmented', role: 'group', 'aria-label': say('Skills, cards and dice') }, ...powers),
      );
      this.controls.replaceChildren(start);
      this.status.textContent = room.teams ? say('Swap seats to choose who plays with whom. Bots fill the open ones.') : say('Share the code, then start when everyone is in.');
    } else {
      this.count.replaceChildren();
      this.controls.replaceChildren();
      const hostName = room.seats.find((s) => s.id === room.host)?.name;
      this.status.textContent = you ? say`${room.classic ? say('Classic match: no abilities. ') : ''}Waiting for ${hostName ?? say('the host')} to start…` : say('The room is full, so you are watching.');
    }
    if (first && mine && !this.back) this.nameInput.focus();
  }
}
