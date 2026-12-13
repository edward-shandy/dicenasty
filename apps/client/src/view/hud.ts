import { netWorth, ownedTiles } from '@dicenasty/engine';
import type { GameState, PlayerId } from '@dicenasty/engine';
import { TOKEN_COLOR, TOKEN_EMOJI, money } from '../format';
import { el } from './dom';

export interface Seat {
  id: PlayerId;
  name: string;
  token: 'corgi' | 'cat' | 'penguin' | 'turtle';
  bot: boolean;
}

/** Left-hand panel: logo, round counter and one card per player. */
export class PlayersView {
  readonly el: HTMLElement;
  private readonly round: HTMLElement;
  private readonly cards = new Map<PlayerId, { root: HTMLElement; cash: HTMLElement; meta: HTMLElement }>();

  constructor(state: GameState, seats: Seat[]) {
    this.round = el('div', { class: 'round num' });
    this.el = el('aside', { class: 'players', 'aria-label': 'Players' }, this.round);
    for (const p of state.players) {
      const seat = seats.find((s) => s.id === p.id)!;
      const cash = el('div', { class: 'player__cash num' });
      const meta = el('div', { class: 'player__meta num' });
      const root = el(
        'section',
        { class: 'player', style: `--pc:${TOKEN_COLOR[p.token]}`, 'aria-label': p.name },
        el('div', { class: 'player__avatar', 'aria-hidden': 'true' }, TOKEN_EMOJI[p.token]),
        el('div', {}, el('div', { class: 'player__name' }, p.name, seat.bot ? el('span', { class: 'player__tag' }, 'BOT') : null), cash, meta),
      );
      this.cards.set(p.id, { root, cash, meta });
      this.el.append(root);
    }
  }

  render(state: GameState): void {
    this.round.textContent = `Round ${state.round} of ${state.config.maxRounds}`;
    for (const p of state.players) {
      const card = this.cards.get(p.id)!;
      card.root.classList.toggle('is-turn', !state.winner && state.players[state.current].id === p.id);
      card.root.classList.toggle('is-out', p.bankrupt);
      card.cash.textContent = p.bankrupt ? 'Bankrupt' : money(p.cash);
      const extras = [
        `${ownedTiles(state, p.id).length} owned`,
        `worth ${money(netWorth(state, p))}`,
        p.shields ? `🛡️${p.shields}` : '',
        p.strandedTurns ? '🏝️ stranded' : '',
        p.jetPending ? '✈️ ready' : '',
      ];
      card.meta.textContent = p.bankrupt ? 'Out of the game' : extras.filter(Boolean).join(' · ');
    }
  }

  floatCash(playerId: PlayerId, delta: number): void {
    const card = this.cards.get(playerId);
    if (!card || delta === 0) return;
    const float = el('span', { class: ['float num', delta > 0 ? 'float--plus' : 'float--minus'] }, `${delta > 0 ? '+' : '−'}${money(Math.abs(delta))}`);
    card.root.append(float);
    float.addEventListener('animationend', () => float.remove());
  }
}
