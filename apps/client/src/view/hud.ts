import { SKILL_TEXT, WORLD_TEXT, characterOf, netWorth, ownedTiles, skillOf, tileAt } from '@dicenasty/engine';
import type { BotLevel, CharacterId, GameState, Gear, PlayerId, TeamId } from '@dicenasty/engine';
import { SKILL_ICON, TOKEN_COLOR, WORLD_ICON, money, tileColor, worldLine } from '../format';
import { el } from './dom';
import { face, faceUrl } from './feelings';
import type { Feeling } from './feelings';
import type { Heard } from '../net/voice';
import { callMark, showHeard } from './mic';
import { TEAM, TeamScore, teamBadge } from './teams';
import { say } from '../i18n';

export interface Seat {
  id: PlayerId;
  name: string;
  token: 'corgi' | 'cat' | 'penguin' | 'turtle';
  bot: boolean;
  /** The card and die this player brings. */
  gear?: Gear;
  /** How well a bot seat plays; local games only. */
  level?: BotLevel;
  /** Online: the seat this tab plays. */
  you?: boolean;
  /** 2v2: the side this seat plays for. */
  team?: TeamId;
}

interface Card {
  root: HTMLElement;
  cash: HTMLElement;
  owned: HTMLElement;
  worth: HTMLElement;
  pips: HTMLElement;
  status: HTMLElement;
  face: HTMLImageElement;
  who: CharacterId;
  /** Ends the mood it is in. */
  mood: number;
}

/** How long a feeling shows before the face settles again. */
const MOOD_MS = 2_600;

/** One name card per player: avatar, name, cash, holdings as group-coloured pips, and status chips. */
export class PlayersView {
  readonly el: HTMLElement;
  private readonly round: HTMLElement;
  private readonly cards = new Map<PlayerId, Card>();
  /** The active world event; hidden while there is none. */
  readonly world: HTMLElement;
  /** 2v2 only: what each team is worth, in place of the plain round number. */
  private readonly score: TeamScore | null;

  constructor(state: GameState, seats: Seat[]) {
    this.round = el('div', { class: 'round num' });
    this.world = el('div', { class: 'world-banner', role: 'status' });
    this.score = state.config.teams ? new TeamScore(state, seats.find((s) => s.you)?.id ?? null) : null;
    this.el = el('aside', { class: ['players', this.score && 'players--teams'], 'aria-label': say('Players') }, this.score?.el ?? this.round, this.world);
    // Corners go clockwise from the top left, so in 2v2 the last two trade places to put partners on the same side.
    const corners = state.config.teams ? [0, 1, 3, 2] : state.players.map((_, i) => i);
    corners.forEach((seatIndex) => {
      const p = state.players[seatIndex];
      const seat = seats.find((s) => s.id === p.id)!;
      const cash = el('div', { class: 'player__cash num' });
      const owned = el('span', { class: 'num' });
      const worth = el('span', { class: 'num' });
      const pips = el('div', { class: 'player__pips', 'aria-hidden': 'true' });
      const status = el('div', { class: 'player__status' });
      const who = characterOf(p);
      const pic = face(who);
      for (const f of ['happy', 'laugh', 'sad', 'angry', 'shock'] as const) new Image().src = faceUrl(who, f);
      const skill = skillOf(p);
      const perk = state.config.skills
        ? el('span', { class: 'player__skill', title: `${SKILL_TEXT[skill].title}: ${SKILL_TEXT[skill].text}`, 'aria-label': say`Skill: ${SKILL_TEXT[skill].title}` }, SKILL_ICON[skill])
        : null;
      const root = el(
        'section',
        { class: ['player', seat.you && 'is-you'], style: `--pc:${TOKEN_COLOR[p.token]};order:${seatIndex + 1}`, 'data-team': p.team, 'aria-label': [p.name, seat.you && '(you)', p.team !== undefined && TEAM[p.team].name].filter(Boolean).join(' ') },
        el('span', { class: 'player__turn' }, say('TURN')),
        el('span', { class: 'player__auto' }, say('AUTO')),
        el('span', { class: 'player__reach' }, say('👑 1 TO WIN')),
        el('div', { class: 'player__avatar' }, el('span', { class: 'player__face', 'aria-hidden': 'true' }, pic), el('b', { class: 'player__seat num', 'aria-hidden': 'true' }, `P${seatIndex + 1}`), perk, p.team === undefined ? null : teamBadge(p.team)),
        el(
          'div',
          { class: 'player__body' },
          el('div', { class: 'player__name' }, el('span', { class: 'player__label' }, p.name), seat.bot ? el('span', { class: 'player__tag' }, seat.level && seat.level !== 'normal' ? say`BOT · ${seat.level === 'easy' ? say('EASY') : say('HARD')}` : say('BOT')) : null, seat.you ? el('span', { class: 'player__tag player__tag--you' }, say('YOU')) : null, callMark()),
          cash,
          status,
          el('div', { class: 'player__meta' }, el('span', {}, '🏠 ', owned), el('span', {}, say('Worth '), worth)),
          pips,
        ),
      );
      this.cards.set(p.id, { root, cash, owned, worth, pips, status, face: pic, who, mood: 0 });
      this.el.append(root);
    });
  }

  render(state: GameState): void {
    this.round.textContent = say`Round ${state.round} of ${state.config.maxRounds}`;
    this.score?.render(state);
    const active = state.world?.active;
    this.world.hidden = !active;
    if (active) {
      this.world.replaceChildren(el('span', { 'aria-hidden': 'true' }, WORLD_ICON[active.id]), ' ', worldLine(active, state.round));
      this.world.title = WORLD_TEXT[active.id].text;
    }
    for (const p of state.players) {
      const card = this.cards.get(p.id)!;
      card.root.classList.toggle('is-turn', !state.winner && state.players[state.current].id === p.id);
      card.root.classList.toggle('is-out', p.bankrupt);
      card.cash.textContent = p.bankrupt ? say('Bankrupt') : money(p.cash);
      const tiles = ownedTiles(state, p.id).sort((a, b) => a - b);
      card.owned.textContent = String(tiles.length);
      card.worth.textContent = money(netWorth(state, p));
      card.pips.replaceChildren(...tiles.map((i) => el('i', { style: `--c:${tileColor(i)}`, title: tileAt(i).name })));
      const chips: [boolean | number, string, string][] = [
        [p.shields, `🛡️${p.shields > 1 ? p.shields : ''}`, say('Shield')],
        [p.insurance, `🧳${p.insurance > 1 ? p.insurance : ''}`, say('Travel Insurance')],
        [p.strandedTurns, '🏝️', say('Stranded')],
        [p.jetPending, '✈️', say('Jet ready')],
      ];
      card.status.replaceChildren(...chips.filter(([on]) => on).map(([, icon, label]) => el('span', { class: 'player__chip', title: label }, icon)));
    }
  }

  /** Moves someone's face for a moment; a bankrupt player stays sad. */
  feel(id: PlayerId, feeling: Feeling): void {
    const card = this.cards.get(id);
    if (!card) return;
    clearTimeout(card.mood);
    const settle = () => {
      card.face.src = faceUrl(card.who, card.root.classList.contains('is-out') ? 'sad' : 'calm');
      card.face.classList.remove('is-moved');
    };
    if (feeling === 'calm') return settle();
    card.face.src = faceUrl(card.who, feeling);
    card.face.classList.remove('is-moved');
    void card.face.offsetWidth;
    card.face.classList.add('is-moved');
    card.mood = window.setTimeout(settle, MOOD_MS);
  }

  card(id: PlayerId): HTMLElement | null {
    return this.cards.get(id)?.root ?? null;
  }

  /** Marks everyone who is one tile from winning. */
  setReach(ids: ReadonlySet<PlayerId>): void {
    for (const [id, card] of this.cards) card.root.classList.toggle('is-close', ids.has(id));
  }

  /** Online: your own card is the button for emotes. */
  sayWith(id: PlayerId, open: (card: HTMLElement) => void): void {
    const card = this.cards.get(id);
    if (!card) return;
    const b = el('button', { class: 'player__say', type: 'button', 'aria-label': say('Send an emote'), title: say('Send an emote') }, el('i', { 'aria-hidden': 'true' }, '💬'));
    b.addEventListener('click', () => open(card.root));
    card.root.append(b);
  }

  setCall(call: ReadonlyMap<PlayerId, Heard>): void {
    for (const [id, card] of this.cards) {
      const heard = call.get(id);
      card.root.classList.toggle('is-in-call', !!heard);
      card.root.classList.toggle('is-talking', heard === 'talking');
      if (heard) showHeard(card.root.querySelector<HTMLElement>('.call-mark')!, heard);
    }
  }

  setPresence(id: PlayerId, connected: boolean): void {
    this.cards.get(id)?.root.classList.toggle('is-offline', !connected);
  }

  setAuto(id: PlayerId, on: boolean): void {
    this.cards.get(id)?.root.classList.toggle('is-auto', on);
  }

  /** Shows an amount before the rest of the state is due, such as salary collected halfway through a walk. */
  setCash(playerId: PlayerId, cash: number): void {
    const card = this.cards.get(playerId);
    if (!card) return;
    card.cash.textContent = money(cash);
    card.cash.classList.remove('is-gain');
    void card.cash.offsetWidth;
    card.cash.classList.add('is-gain');
  }

  floatCash(playerId: PlayerId, delta: number): void {
    const card = this.cards.get(playerId);
    if (!card || delta === 0) return;
    const float = el('span', { class: ['float num', delta > 0 ? 'float--plus' : 'float--minus'] }, `${delta > 0 ? '+' : '−'}${money(Math.abs(delta))}`);
    card.root.append(float);
    float.addEventListener('animationend', () => float.remove());
  }
}
