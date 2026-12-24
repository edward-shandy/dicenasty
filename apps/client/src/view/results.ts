import { netWorth, playerById } from '@dicenasty/engine';
import type { GameState, Player, PlayerId, TeamId } from '@dicenasty/engine';
import { REMATCH_MS, levelOf } from '@dicenasty/room';
import type { Reward, RoomView } from '@dicenasty/room';
import { TOKEN_COLOR, WIN_TEXT, money } from '../format';
import { amount, bust, coin, standing } from './card';
import { ART, GOLD_LAUREL, ICON, art } from './icons';
import { graphics } from '../three/graphics';
import winTall from '../assets/results/win-tall.webp?url';
import winWide from '../assets/results/win-wide.webp?url';
import loseTall from '../assets/results/lose-tall.webp?url';
import loseWide from '../assets/results/lose-wide.webp?url';
import { sound } from '../audio/sound';
import { el, reducedMotion, sleep } from './dom';
import type { Tally } from './tally';
import { TEAM, TEAMS, teamBadge, teamWorth } from './teams';
import { say } from '../i18n';

export type Outcome = 'victory' | 'defeat' | 'winner';

const TALL = '(max-aspect-ratio: 1/1)';
const scenery = (outcome: Outcome) => (outcome === 'defeat' ? { wide: loseWide, tall: loseTall } : { wide: winWide, tall: winTall });

/** Asks for what the results show while the last moment still plays on the board. */
export function preloadResults(state: GameState, outcome: Outcome): void {
  const { wide, tall } = scenery(outcome);
  new Image().src = matchMedia(TALL).matches ? tall : wide;
  for (const p of state.players) standing(p, outcome === 'defeat' ? 'lose' : 'win');
}

/** How the end looks from this screen: won or lost for the people playing here, or simply who won when they were on both sides or only watched. */
export function outcomeFor(state: GameState, here: readonly PlayerId[]): Outcome {
  const { playerId, team } = state.winner!;
  const won = here.map((id) => (team === undefined ? id === playerId : playerById(state, id).team === team));
  if (!won.length || (won.includes(true) && won.includes(false))) return 'winner';
  if (won[0]) return 'victory';
  // Several rivals at one screen all lost to a bot; it reads as one defeat.
  return 'defeat';
}

/** Best first: the winner, then whoever is worth most, then the bankrupt, the last to fall before the first. */
export function standings(state: GameState, tally: Tally): Player[] {
  const first = (p: Player) => Number(p.id === state.winner?.playerId);
  return [...state.players].sort(
    (a, b) => first(b) - first(a) || Number(a.bankrupt) - Number(b.bankrupt) || netWorth(state, b) - netWorth(state, a) || (tally.outRound(b.id) ?? 0) - (tally.outRound(a.id) ?? 0),
  );
}

const ORDINAL = ['', say('1st'), say('2nd'), say('3rd'), say('4th')];

/** One sentence that puts the result in numbers, from the side of the people playing here. */
export function verdict(state: GameState, tally: Tally, here: readonly PlayerId[]): string {
  const { playerId, team } = state.winner!;
  const winner = playerById(state, playerId);
  const outcome = outcomeFor(state, here);
  const rounds = state.round === 1 ? say`${state.round} round` : say`${state.round} rounds`;
  if (team !== undefined) {
    const lead = teamWorth(state, team) - teamWorth(state, (1 - team) as TeamId);
    if (outcome !== 'defeat') return lead > 0 ? say`${money(lead)} ahead after ${rounds}` : say`Decided in ${rounds}`;
    return lead > 0 ? say`You were ${money(lead)} behind after ${rounds}` : say(`You were ahead on money, but the board was theirs`);
  }
  if (outcome !== 'defeat') return say`Worth ${money(netWorth(state, winner))} after ${rounds}`;
  const me = playerById(state, here[0]);
  if (here.length > 1) return say`Decided in ${rounds}`;
  const out = tally.outRound(me.id);
  if (me.bankrupt) return out ? say`You held on until round ${out}` : say('Bankrupt, but not beaten for good');
  const place = ORDINAL[standings(state, tally).findIndex((p) => p.id === me.id) + 1];
  const gap = netWorth(state, winner) - netWorth(state, me);
  return gap > 0 ? say`You came ${place}, ${money(gap)} behind ${winner.name}` : say`You came ${place}, richer than ${winner.name} but beaten on the board`;
}

/** Letters that drop in one after the other. */
const bigWord = (word: string): HTMLElement =>
  el('h2', { class: 'results__word', 'aria-label': word, style: `--n:${Math.max(6, word.length + 0.8 * (word.match(/[mw]/gi)?.length ?? 0))}` }, ...[...word].map((c, i) => el('span', { 'aria-hidden': 'true', 'data-l': c, style: `--i:${i}` }, c)));

/** The sentence with its sum of money in gold. */
const gilded = (text: string): (string | HTMLElement)[] => text.split(/(\$[\d,.]*\d)/).map((part, i) => (i % 2 ? el('b', { class: 'num' }, part) : part));

/** Something between the two halves of a wreath. */
const wreathed = (...inside: (Node | string)[]): (Node | string)[] => [art('laurel', GOLD_LAUREL), ...inside, art('laurel laurel--right', GOLD_LAUREL)];

/** Sparks of light: where each one sits in its box, in percent, and how large it is. */
const gleams = (...spots: (readonly [x: number, y: number, size: number])[]): HTMLElement =>
  el('span', { class: 'gleams', 'aria-hidden': 'true' }, ...spots.map(([x, y, size], i) => el('i', { style: `left:${x}%;top:${y}%;--g:${size};--i:${i}` })));

/** Money that counts up to its amount. */
function counting(amount: number, delay: number): HTMLElement {
  const node = el('b', { class: 'num' }, money(amount));
  if (reducedMotion() || amount <= 0) return node;
  node.textContent = money(0);
  const from = performance.now() + delay;
  const run = () => {
    const k = Math.min(1, Math.max(0, (performance.now() - from) / 900));
    node.textContent = money(amount * (1 - (1 - k) ** 3));
    if (k < 1) setTimeout(run, 33);
  };
  setTimeout(run, delay);
  return node;
}

const PETALS = ['#ffd3e6', '#ff9cc4', '#ffb8d6', '#fff0f7', '#ffcf5a', '#ff86b4'];

/** Blossom and gold on the wind for a win, rain for a loss. */
function weather(outcome: Outcome): HTMLElement {
  const box = el('div', { class: 'results__weather', 'aria-hidden': 'true' });
  if (reducedMotion()) return box;
  const count = (outcome === 'defeat' ? 46 : 40) / (graphics.grade === 'low' ? 2 : 1);
  for (let i = 0; i < count; i++) {
    const r = (k: number) => (i * k) % 1;
    box.append(
      el('i', {
        style: `left:${(r(0.618) * 104 - 2).toFixed(1)}%;--d:${(r(0.377) * -12).toFixed(2)}s;--t:${(outcome === 'defeat' ? 0.7 + r(0.73) * 0.4 : 7 + r(0.73) * 5).toFixed(2)}s;--c:${PETALS[i % PETALS.length]};--s:${(0.7 + r(0.29) * 0.8).toFixed(2)};--x:${Math.round(r(0.83) * 120 - 60)}px`,
      }),
    );
  }
  return box;
}

const button = (label: string | Node, kind: string, onClick: () => void): HTMLButtonElement => {
  const b = el('button', { class: kind, type: 'button' }, label);
  b.addEventListener('click', onClick);
  return b;
};

export interface ResultActions {
  /** Plays again; online it says ready, or takes that back. */
  again: (on: boolean) => void;
  /** Out of the match and its room, to the player's own lobby. */
  lobby: () => void;
  /** Online: back to the room with everyone, for the host. */
  room?: () => void;
  /** On one device: other people or bots in the seats. */
  players?: () => void;
}

/** A plum button with an icon, and a briefer word for narrow and low screens. */
const pill = (icon: string, label: string, brief: string, onClick: () => void): HTMLButtonElement => {
  const node = button(art('results__icon', icon), 'results__pill', onClick);
  node.append(el('span', { class: 'wide' }, label), el('span', { class: 'brief' }, brief));
  node.setAttribute('aria-label', label);
  return node;
};

/** The end of a match: who won and why, everyone's standing, the best feats, and what to do next. */
export class Results {
  readonly el: HTMLElement;
  readonly outcome: Outcome;
  private readonly again: HTMLButtonElement;
  private readonly word: HTMLElement;
  private readonly back: HTMLButtonElement;
  private readonly toRoom: HTMLButtonElement | null;
  private readonly coins = el('p', { class: 'results__coins', 'aria-live': 'polite', hidden: true });
  private readonly exp = el('div', { class: 'results__exp', hidden: true });
  private readonly rows = new Map<PlayerId, HTMLElement>();
  /** Online: this screen has said it is ready. */
  private ready = false;
  /** When the next match starts whoever has answered, in performance.now() time. */
  private startsAt: number | null = null;
  private count = '';
  private ticking = 0;

  constructor(host: HTMLElement, state: GameState, tally: Tally, here: readonly PlayerId[], actions: ResultActions) {
    const { playerId, team, reason } = state.winner!;
    const winner = playerById(state, playerId);
    this.outcome = outcomeFor(state, here);
    const lost = this.outcome === 'defeat';
    const who = team === undefined ? winner.name : TEAM[team].name;

    // On the stage: whoever this screen feels for, partners together.
    const sideOf = (p: Player) => (p.team === undefined ? [p] : state.players.filter((q) => q.team === p.team));
    const stars = lost ? (here.length > 1 && team === undefined ? here.map((id) => playerById(state, id)) : sideOf(playerById(state, here[0]))) : sideOf(winner);
    const heroes = stars.slice(0, 2);
    // Of two partners, the one who brought in more.
    const best = heroes.length > 1 && netWorth(state, heroes[1]) > netWorth(state, heroes[0]) ? heroes[1] : heroes[0];
    const { wide, tall } = scenery(this.outcome);

    this.word = el('span');
    this.again = button(art('results__die', ART.die), 'results__again', () => actions.again(!this.ready));
    this.again.append(this.word);
    this.toRoom = actions.room ? pill(ICON.friends, say('TO ROOM'), say('ROOM'), actions.room) : null;
    if (this.toRoom) this.toRoom.hidden = true;
    this.back = button(say('RESULTS'), 'btn btn--gold btn--small results__back', () => this.toggle(true));
    this.back.hidden = true;
    const awards = tally.awards(state);

    this.el = el(
      'section',
      { class: ['results', graphics.grade === 'low' && 'is-plain'], 'data-outcome': this.outcome, role: 'dialog', 'aria-modal': 'true', 'aria-label': lost ? say('Defeat') : say`${who} wins` },
      el('div', { class: 'results__view', 'aria-hidden': 'true' }, el('picture', {}, el('source', { media: TALL, srcset: tall }), el('img', { src: wide, alt: '', draggable: 'false' }))),
      weather(this.outcome),
      el(
        'div',
        { class: 'results__page' },
        el(
          'div',
          { class: 'results__show' },
          el(
            'div',
            { class: 'results__title' },
            art('results__crown', ART.crown),
            gleams([27, 32, 74], [34, 30, 34], [63, 34, 26], [71, 33, 104], [76, 44, 30], [15, 88, 60], [90, 80, 40]),
            ...wreathed(bigWord(lost ? say('Defeat') : this.outcome === 'victory' ? say('Victory!') : say('Winner!'))),
          ),
          el('p', { class: 'results__why' }, gleams([1, 50, 62], [99, 50, 62]), el('b', {}, lost ? say`${who} wins` : this.outcome === 'winner' || team !== undefined ? say`${who} wins!` : WIN_TEXT[reason]), lost || this.outcome === 'winner' || team !== undefined ? el('span', {}, WIN_TEXT[reason]) : null),
          el(
            'div',
            { class: ['results__stage', heroes.length > 1 && 'is-pair'] },
            ...heroes.map((p, i) =>
              el(
                'figure',
                { class: 'results__hero', style: `--i:${i}` },
                standing(p, lost ? 'lose' : 'win'),
                el('figcaption', {}, !lost && p === best ? el('em', {}, 'MVP') : null, el('span', { class: 'results__plate' }, lost ? null : gleams([12, -14, 44], [86, -18, 70], [50, 100, 90]), ...wreathed(el('b', {}, p.name)))),
              ),
            ),
          ),
        ),
        el(
          'div',
          { class: 'results__side' },
          el(
            'div',
            { class: 'results__board' },
            gleams([50, 0, 110], [94, 13, 46], [50, 100, 90]),
            el('p', { class: 'results__verdict' }, ...gilded(verdict(state, tally, here))),
            this.coins,
            this.exp,
            this.table(state, tally, here),
            awards.length
              ? el(
                  'ul',
                  { class: 'results__awards', 'aria-label': say('Best feats') },
                  ...awards.map((a, i) => el('li', { style: `--i:${i}` }, art('results__feat', ART[a.art]), el('b', {}, a.title), el('span', {}, playerById(state, a.playerId).name), el('small', { class: 'num' }, a.value))),
                )
              : null,
          ),
          el(
            'div',
            { class: 'results__actions' },
            this.again,
            el(
              'div',
              { class: 'results__pills' },
              pill(ICON.home, say('TO LOBBY'), say('LOBBY'), actions.lobby),
              this.toRoom,
              actions.players ? pill(ICON.friends, say('CHANGE PLAYERS'), say('PLAYERS'), actions.players) : null,
              pill(ICON.chart, say('VIEW BOARD'), say('BOARD'), () => this.toggle(false)),
            ),
          ),
        ),
      ),
    );
    this.tick();
    this.el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.toggle(false);
    });
    host.append(this.el, this.back);
    this.again.focus({ preventScroll: true });
  }

  /** What the match earned, or why it earned nothing. */
  setReward(reward: Reward | null): void {
    this.coins.hidden = false;
    if (!reward) this.coins.replaceChildren(say('No connection, so this match earned no coins or EXP.'));
    else if (!reward.total) this.coins.replaceChildren(reward.limit === 'solo' ? say("You have earned all of today's coins and EXP against bots. Online matches still pay.") : say("You have earned all of today's coins for matches. Come back tomorrow."));
    else this.coins.replaceChildren(...wreathed(coin(), el('b', { class: 'num' }, `+${amount(reward.total)}`), el('span', {}, reward.parts.map((x) => `${say(x.label)} ${x.coins}`).join(' · '), el('small', { class: 'num' }, say`You have ${amount(reward.coins)}`))));
    this.coins.classList.toggle('is-note', !reward?.total);
    if (reward?.exp) void this.showExp(reward.exp);
  }

  /** The experience runs into its bar, and starts it afresh at every new level. */
  private async showExp({ gained, now, coins, packs }: NonNullable<Reward['exp']>): Promise<void> {
    const end = levelOf(now);
    let { level, into, need } = levelOf(now - gained);
    const badge = el('b', { class: 'results__level' });
    const fill = el('i');
    const far = el('small', { class: 'num' });
    const gift = el('p', { class: 'results__gift', 'aria-live': 'polite', hidden: true });
    const show = () => {
      badge.textContent = say`Lv. ${level}`;
      fill.style.width = `${(into / need) * 100}%`;
      far.textContent = `${amount(into)} / ${amount(need)}`;
    };
    const still = reducedMotion();
    if (still) ({ level, into, need } = end);
    show();
    this.exp.hidden = false;
    this.exp.replaceChildren(badge, el('span', { class: 'results__bar' }, fill), el('b', { class: 'results__gained num' }, say`+${gained} EXP`), far, gift);
    const cheer = () => {
      gift.hidden = false;
      gift.replaceChildren(el('b', {}, say`LEVEL ${end.level}!`), el('span', {}, coin(), ` +${amount(coins)}`), packs ? el('span', {}, packs === 1 ? say('1 free pack in the shop') : say`${packs} free packs in the shop`) : '');
    };
    if (still) {
      if (coins) cheer();
      return;
    }
    await sleep(1_100);
    if (!this.el.isConnected) return;
    // No match brings more than one level: the shortest takes all that a win gives.
    if (level < end.level) {
      into = need;
      show();
      await sleep(800);
      if (!this.el.isConnected) return;
      // Empty again at once, not running backwards.
      fill.style.transition = 'none';
      ({ level, need } = end);
      into = 0;
      show();
      void fill.offsetWidth;
      fill.style.transition = '';
      this.exp.classList.add('is-up');
      sound.play('set');
      cheer();
    }
    ({ into } = end);
    show();
  }

  /** Steps aside so the final board can be looked at, or comes back. */
  private toggle(on: boolean): void {
    this.el.hidden = !on;
    this.back.hidden = on;
    this.el.classList.add('is-seen');
    (on ? this.again : this.back).focus({ preventScroll: true });
  }

  /** Online: who is ready to play again, and how long the others have. */
  setRoom(room: RoomView, you: PlayerId | null): void {
    if (room.phase !== 'over') return;
    const here = room.seats.filter((s) => s.kind === 'human' && s.connected);
    const ready = here.filter((s) => s.again);
    this.ready = ready.some((s) => s.id === you);
    // Only people at the table can ask for another match.
    this.again.hidden = !here.some((s) => s.id === you);
    if (this.toRoom) this.toRoom.hidden = room.host !== you;
    for (const [id, row] of this.rows) row.classList.toggle('is-ready', ready.some((s) => s.id === id));
    this.startsAt = ready.length ? (this.startsAt ?? performance.now() + REMATCH_MS) : null;
    this.count = here.length > 1 ? ` ${ready.length}/${here.length}` : '';
    this.tick();
  }

  private tick(): void {
    clearTimeout(this.ticking);
    const left = this.startsAt === null ? null : Math.max(0, Math.ceil((this.startsAt - performance.now()) / 1000));
    this.again.classList.toggle('is-waiting', this.ready);
    this.word.replaceChildren(
      el('b', {}, this.ready ? say`READY${this.count}` : say('PLAY AGAIN')),
      ...(left === null ? [] : [el('small', { class: 'num' }, this.ready ? say`Starts in ${left} s` : say`${this.count.trim()} ready · ${left} s`)]),
    );
    if (left) this.ticking = window.setTimeout(() => this.tick(), 250);
  }

  remove(): void {
    clearTimeout(this.ticking);
    this.el.remove();
    this.back.remove();
  }

  private table(state: GameState, tally: Tally, here: readonly PlayerId[]): HTMLElement {
    const order = standings(state, tally);
    const row = (p: Player, i: number, place: number | null) => {
      const worth = netWorth(state, p);
      const out = tally.outRound(p.id);
      const node = el(
        'li',
        { class: ['results__row', p.id === state.winner!.playerId && place !== null && 'is-first', here.length === 1 && here[0] === p.id && 'is-you'], style: `--i:${i};--pc:${TOKEN_COLOR[p.token]}` },
        place === null ? null : el('span', { class: 'results__place num', 'data-place': String(place) }, ...wreathed(el('b', {}, String(place)))),
        el('span', { class: 'results__face', 'aria-hidden': 'true' }, bust(p)),
        el('span', { class: 'results__name' }, el('span', {}, p.name), here.length === 1 && here[0] === p.id ? el('em', {}, say('You')) : null),
        p.bankrupt ? el('b', { class: 'results__out' }, ...(out ? [say('Out'), el('span', {}, say` in round ${out}`), el('i', { 'aria-hidden': 'true' }, ` R${out}`)] : [say('Bankrupt')])) : counting(worth, 1_100 + i * 160),
      );
      this.rows.set(p.id, node);
      return node;
    };
    if (state.winner!.team === undefined) return el('ol', { class: 'results__table' }, ...order.map((p, i) => row(p, i, i + 1)));
    // Two sides: the winners first, each with what they were worth together.
    const sides = [...TEAMS].sort((a, b) => Number(b === state.winner!.team) - Number(a === state.winner!.team));
    return el(
      'div',
      { class: 'results__table results__table--teams' },
      ...sides.map((t, k) =>
        el(
          'section',
          { class: ['results__team', k === 0 && 'is-first'], 'data-team': t },
          el('header', {}, teamBadge(t, true), counting(teamWorth(state, t), 1_100 + k * 300)),
          el('ol', {}, ...order.filter((p) => p.team === t).map((p, i) => row(p, k * 2 + i, null))),
        ),
      ),
    );
  }
}

/** Shown when someone at this screen goes bankrupt while the others play on. Resolves once they have read it. */
export function knockedOut(host: HTMLElement, state: GameState, player: Player, alone: boolean, leave: { label: string; run: () => void }): { el: HTMLElement; closed: Promise<void> } {
  const partner = player.team === undefined ? null : state.players.find((p) => p.team === player.team && p.id !== player.id && !p.bankrupt);
  let done = () => {};
  const closed = new Promise<void>((resolve) => (done = resolve));
  const watch = button(partner ? say`CHEER ON ${partner.name.toUpperCase()}` : say('KEEP WATCHING'), 'btn', () => {
    box.remove();
    done();
  });
  const box = el(
    'div',
    { class: 'knockout', style: `--rain: url("${loseWide}")` },
    el(
      'div',
      { class: 'knockout__card', role: 'dialog', 'aria-modal': 'true', 'aria-label': say('Out of money'), style: `--pc:${TOKEN_COLOR[player.token]}` },
      el('div', { class: 'knockout__art', 'aria-hidden': 'true' }, standing(player, 'lose')),
      el('h2', {}, alone ? say("You're out of money") : say`${player.name} is out of money`),
      el(
        'p',
        {},
        partner
          ? say`${partner.name} plays on for ${TEAM[player.team!].name}. If ${partner.name} wins, you both do.`
          : say`Out in round ${state.round}. The others play on for the crown.`,
      ),
      el('div', { class: 'knockout__actions' }, watch, button(leave.label, 'btn btn--ghost', leave.run)),
    ),
  );
  host.append(box);
  watch.focus({ preventScroll: true });
  return { el: box, closed };
}
