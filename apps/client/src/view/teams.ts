import { netWorth } from '@dicenasty/engine';
import type { GameState, PlayerId, TeamId } from '@dicenasty/engine';
import { money } from '../format';
import { el } from './dom';
import { say } from '../i18n';

/** The two sides of a 2v2 match. */
export const TEAM: Record<TeamId, { name: string; emblem: string; color: string }> = {
  0: { name: say('Team Sun'), emblem: '☀️', color: '#ffb627' },
  1: { name: say('Team Moon'), emblem: '🌙', color: '#5865e0' },
};

export const TEAMS = [0, 1] as const satisfies readonly TeamId[];

/** Seats 1 and 3 play against 2 and 4. */
export const teamOfSeat = (index: number): TeamId => (index % 2) as TeamId;

/** Four seats in playing order, turned so that the first one gets the next partner; three turns come back round. */
export const swapPartners = <T>([a, b, c, d]: readonly T[]): T[] => [a, c, d, b];

export const teamWorth = (state: GameState, team: TeamId): number => state.players.filter((p) => p.team === team).reduce((sum, p) => sum + netWorth(state, p), 0);

/** The badge that marks a player's side. */
export const teamBadge = (team: TeamId, withName = false): HTMLElement =>
  el('span', { class: 'team-badge', 'data-team': team, title: TEAM[team].name }, el('span', { 'aria-hidden': withName ? 'true' : undefined }, TEAM[team].emblem), withName ? ` ${TEAM[team].name}` : null);

/** What both teams are worth, as a tug of war around the round number. */
export class TeamScore {
  readonly el: HTMLElement;
  private readonly sums = TEAMS.map(() => el('b', { class: 'num' }));
  private readonly round = el('span', { class: 'team-score__round num' });

  constructor(state: GameState, you: PlayerId | null) {
    const mine = state.players.find((p) => p.id === you)?.team;
    const side = (t: TeamId) => el('span', { class: ['team-score__side', mine === t && 'is-yours'], 'data-team': t, title: TEAM[t].name }, el('span', { 'aria-label': TEAM[t].name }, TEAM[t].emblem), this.sums[t]);
    this.el = el('div', { class: 'team-score' }, side(0), this.round, side(1), el('i', { class: 'team-score__bar', 'aria-hidden': 'true' }));
  }

  render(state: GameState): void {
    const [a, b] = TEAMS.map((t) => teamWorth(state, t));
    this.sums[0].textContent = money(a);
    this.sums[1].textContent = money(b);
    this.round.textContent = say`Round ${state.round} of ${state.config.maxRounds}`;
    this.el.style.setProperty('--share', `${Math.round((a / Math.max(1, a + b)) * 100)}%`);
  }
}
