import { ECONOMY, FORTUNE_TEXT, WORLD_TEXT, GROUPS, isCountry, isProperty, levelCost, netWorth, playerById, propertyTile, rentFor, round10, tileAt, wondersOwned } from '@dicenasty/engine';
import type { ActiveWorldEvent, BuildOption, FortuneCardId, GameState, Level, PendingDecision, PlayerId } from '@dicenasty/engine';
import { CARD_TINT, LEVEL_ICON, LEVEL_NAME, TOKEN_EMOJI, TOURISM_NAME, WIN_TEXT, WORLD_ICON, money, tileColor, worldTitle } from '../format';
import { el, sleep } from './dom';
import { FLAG_URL } from './flags';
import { LANDMARKS, landmarkUrl } from './landmarks';

type Pending<T extends PendingDecision['type']> = Extract<PendingDecision, { type: T }>;

const FORTUNE_ICON: Record<FortuneCardId, string> = {
  TAX_REFUND: '💵',
  BONUS_SALARY: '💼',
  TRAVEL_TICKET: '🎫',
  STORM: '⛈️',
  SHIELD: '🛡️',
  FREE_UPGRADE: '🏗️',
  DONATION: '🎁',
  TRADE_DEAL: '🤝',
  TYPHOON: '🌀',
  BIRTHDAY: '🎂',
  TAILWIND: '⛵',
  HOMEWARD: '🏁',
  INSURANCE: '🧳',
  STREET_FESTIVAL: '🎊',
};

interface CardSpec {
  sceneColor: string;
  art: HTMLElement;
  postmark?: [string, string];
  ribbon: string;
  title: string;
  sub?: string;
  body?: HTMLElement[];
  actions: HTMLElement[];
  className?: string;
  label: string;
}

/** Rent the tile would charge at a level if this player owned it. */
function rentIfOwned(state: GameState, tile: number, owner: PlayerId, level: Level): number {
  return rentFor({ ...state, properties: { ...state.properties, [tile]: { owner, level, festival: state.properties[tile]?.festival ?? 0 } } }, tile);
}

/** Postcard scene for a property: its landmark illustration, the flag as a stamp, and a caption. */
function sceneArt(tile: number): HTMLElement {
  const t = propertyTile(tile);
  const landmark = LANDMARKS[t.id];
  const url = landmarkUrl(t.id);
  return el(
    'div',
    // The small picture shows (blurred by its size) until the full one has arrived.
    { class: 'scene-art', style: url ? `background-image:url("${landmarkUrl(t.id, true)}")` : undefined },
    url ? el('img', { class: 'scene-art__img', src: url, alt: `${landmark.name}, ${landmark.place}` }) : null,
    isCountry(t) ? el('div', { class: 'scene-art__stamp' }, el('img', { src: FLAG_URL[t.flag], alt: `Flag of ${t.name}` })) : null,
    landmark ? el('span', { class: 'scene-art__caption' }, el('b', {}, landmark.name), el('span', {}, landmark.place)) : null,
  );
}

/** The four steps to a Tourism Monopoly with the rent each one brings; `held` marks how far a player is. */
function tourism(held: number): HTMLElement {
  return el(
    'ol',
    { class: 'tourism', 'aria-label': `Tourism: ${held} of 4 Wonders` },
    ...[1, 2, 3, 4].map((n) =>
      el(
        'li',
        { class: ['tourism__step', n < held && 'is-done', n === held && 'is-now'], 'aria-current': n === held ? 'step' : undefined },
        el('span', { class: 'tourism__stars', 'aria-hidden': 'true' }, n === 4 ? '👑' : '★'.repeat(n)),
        el('b', {}, TOURISM_NAME[n]),
        el('span', { class: 'num' }, n === 4 ? 'You win!' : money(ECONOMY.wonderRent[n])),
      ),
    ),
  );
}

const SPECIAL_ICON: Record<string, string> = { start: '🏁', island: '🏝️', festival: '🎉', jet: '✈️', fortune: '🎴', tax: '💰' };

const SPECIAL_TITLE: Record<string, string> = { start: 'Payday', island: 'Castaway', festival: 'Party time', jet: 'Fly anywhere', fortune: 'Try your luck', tax: 'Taxman calls' };

const SPECIAL_TEXT: Record<string, string> = {
  start: `Pass or land here to collect ${money(ECONOMY.salary)} salary.`,
  island: `Stranded! Roll doubles to sail away, or pay ${money(ECONOMY.bail)} bail.`,
  festival: 'Host a festival on one of your countries: its rent doubles, up to three times.',
  jet: 'Next turn, fly to any tile you like instead of rolling.',
  fortune: 'Draw a Fortune Card: windfalls, storms, shields and more.',
  tax: `Pay ${Math.round(ECONOMY.taxRate * 100)}% of the value of everything you own.`,
};

const button = (label: string, variant: '' | 'coral' | 'gold' | 'ghost', onClick: () => void, disabled = false): HTMLButtonElement => {
  const b = el('button', { class: ['btn', variant && `btn--${variant}`], type: 'button' }, label);
  b.disabled = disabled;
  b.addEventListener('click', onClick);
  return b;
};

export class Popups {
  private modal: HTMLElement | null = null;
  private detailModal: HTMLElement | null = null;

  constructor(private readonly host: HTMLElement) {}

  close(): void {
    this.modal?.remove();
    this.modal = null;
  }

  get open(): boolean {
    return this.modal !== null;
  }

  private show(spec: CardSpec, onEscape?: () => void): HTMLElement {
    this.close();
    this.closeDetail();
    const card = this.build(spec);
    const modal = el('div', { class: 'modal' }, card);
    modal.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && onEscape) onEscape();
    });
    this.host.append(modal);
    this.modal = modal;
    (spec.actions.find((a) => !(a as HTMLButtonElement).disabled) as HTMLElement | undefined)?.focus();
    return card;
  }

  closeDetail(): void {
    this.detailModal?.remove();
    this.detailModal = null;
  }

  /** Details of any tile: its landmark, price table and owner, or what a special tile does. */
  detail(state: GameState, index: number): void {
    this.closeDetail();
    const tile = tileAt(index);
    const close = button('CLOSE', '', () => this.closeDetail());
    let spec: CardSpec;
    if (isProperty(tile)) {
      const prop = state.properties[index];
      const owner = prop ? playerById(state, prop.owner) : null;
      const rows = isCountry(tile)
        ? ([0, 1, 2, 3, 4] as Level[]).map((l) => [LEVEL_NAME[l], money(levelCost(tile, l)), money(round10(tile.price * ECONOMY.rentRate[l])), prop?.level === l] as const)
        : [];
      const country = isCountry(tile);
      const table = el(
        'table',
        { class: 'rent-table num' },
        el('thead', {}, el('tr', {}, el('th', {}, country ? 'Build' : 'Owner holds'), country ? el('th', {}, 'Total cost') : null, el('th', {}, 'Rent'))),
        el('tbody', {}, ...rows.map(([a, b, c, now]) => el('tr', { class: now ? 'is-current' : '' }, el('td', {}, a), country ? el('td', {}, b) : null, el('td', {}, c)))),
      );
      const mates = isCountry(tile) ? GROUPS[tile.group].filter((i) => i !== index).map((i) => tileAt(i).name) : [];
      const note = isCountry(tile)
        ? `Own ${mates.join(' and ')} as well and rent doubles.`
        : 'Every Wonder you add makes all of yours grow, on the board and in rent. Own all four and you win on the spot.';
      spec = {
        label: `${tile.name} details`,
        sceneColor: tileColor(index),
        art: sceneArt(index),
        postmark: owner ? ['Rent now', money(rentFor(state, index))] : ['Land price', money(tile.price)],
        ribbon: tile.name,
        title: owner ? `Owned by ${owner.name}` : 'For sale',
        sub: owner && isCountry(tile) ? `${LEVEL_NAME[prop!.level]}${prop!.festival ? ` · festival ×${2 ** prop!.festival}` : ''}` : undefined,
        body: [country ? table : tourism(owner ? wondersOwned(state, owner.id) : 0), el('p', { class: 'postcard__note' }, note)],
        actions: [close],
        className: 'postcard--detail',
      };
    } else {
      spec = {
        label: `${tile.name} details`,
        sceneColor: CARD_TINT[tile.kind] ?? '#ffb22e',
        art: el('div', { class: 'stamp-wrap' }, el('div', { class: 'stamp' }, el('div', { class: 'stamp__art' }, SPECIAL_ICON[tile.kind]))),
        ribbon: tile.name,
        title: SPECIAL_TITLE[tile.kind],
        sub: SPECIAL_TEXT[tile.kind],
        actions: [close],
        className: 'postcard--detail',
      };
    }
    const modal = el('div', { class: 'modal modal--detail' }, this.build(spec));
    modal.addEventListener('click', (e) => {
      if (e.target === modal) this.closeDetail();
    });
    modal.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.closeDetail();
    });
    this.host.append(modal);
    this.detailModal = modal;
    close.focus();
  }

  private build(spec: CardSpec): HTMLElement {
    const sight = spec.art.classList.contains('scene-art');
    return el(
      'div',
      { class: ['postcard', sight && 'postcard--sight', spec.className], role: 'dialog', 'aria-modal': 'true', 'aria-label': spec.label },
      el(
        'div',
        { class: 'postcard__look' },
        el(
          'div',
          { class: 'postcard__scene', style: `--group:${spec.sceneColor}` },
          spec.art,
          spec.postmark ? el('div', { class: 'postmark' }, el('span', {}, spec.postmark[0]), el('strong', { class: 'num' }, spec.postmark[1])) : null,
        ),
        el('div', { class: 'ribbon' }, spec.ribbon),
      ),
      el(
        'div',
        { class: 'postcard__info' },
        el('h2', { class: 'postcard__title num' }, spec.title),
        spec.sub ? el('p', { class: 'postcard__sub' }, spec.sub) : null,
        ...(spec.body ?? []),
        el('div', { class: 'postcard__actions' }, ...spec.actions),
      ),
    );
  }

  /** Level picker shared by the buy and upgrade cards; returns the picker and a getter for the choice. */
  private picker(options: BuildOption[], onChange: (o: BuildOption) => void): { node: HTMLElement; selected: () => BuildOption } {
    let selected = options[options.length - 1];
    const buttons = options.map((o) => {
      const b = el(
        'button',
        { class: 'level', type: 'button', 'aria-pressed': String(o === selected) },
        el('span', { class: 'level__icon', 'aria-hidden': 'true' }, LEVEL_ICON[o.level]),
        el('span', { class: 'level__name' }, LEVEL_NAME[o.level]),
        el('span', { class: 'level__cost num' }, money(o.cost)),
      );
      b.addEventListener('click', () => {
        selected = o;
        buttons.forEach((x, i) => x.setAttribute('aria-pressed', String(options[i] === o)));
        onChange(o);
      });
      return b;
    });
    return { node: el('div', { class: 'levels', role: 'group', 'aria-label': 'Building level' }, ...buttons), selected: () => selected };
  }

  buy(state: GameState, p: Pending<'BUY'>, onBuy: (level: Level) => void, onPass: () => void): void {
    const tile = propertyTile(p.tile);
    const me = playerById(state, p.playerId);
    const facts = el('div', { class: 'facts num' });
    const title = el('span');
    const update = (o: BuildOption) => {
      title.textContent = `Buy for ${money(o.cost)}?`;
      facts.replaceChildren(
        el('span', {}, 'Rent ', el('b', {}, money(rentIfOwned(state, p.tile, me.id, o.level)))),
        el('span', {}, 'Cash after ', el('b', {}, money(me.cash - o.cost))),
      );
    };
    const pick = this.picker(p.options, update);
    const card = this.show(
      {
        label: `Buy ${tile.name}`,
        sceneColor: tileColor(p.tile),
        art: sceneArt(p.tile),
        postmark: ['Land price', money(tile.price)],
        ribbon: tile.name,
        title: '',
        sub: isCountry(tile) ? `${me.name}, pick how much to build right away.` : `${me.name}, nobody can take a Wonder over. Collect all four to win.`,
        body: [isCountry(tile) ? (p.options.length > 1 ? pick.node : el('span')) : tourism(wondersOwned(state, me.id) + 1), facts],
        actions: [button('BUY', '', () => onBuy(pick.selected().level)), button('PASS', 'coral', onPass)],
      },
      onPass,
    );
    card.querySelector('.postcard__title')!.append(title);
    update(pick.selected());
  }

  upgrade(state: GameState, p: Pending<'UPGRADE'>, onBuild: (level: Level) => void, onSkip: () => void): void {
    const tile = propertyTile(p.tile);
    const me = playerById(state, p.playerId);
    const current = state.properties[p.tile].level;
    const facts = el('div', { class: 'facts num' });
    const title = el('span');
    const update = (o: BuildOption) => {
      title.textContent = `Build for ${money(o.cost)}?`;
      facts.replaceChildren(
        el('span', {}, 'Rent ', el('b', {}, `${money(rentFor(state, p.tile))} → ${money(rentIfOwned(state, p.tile, me.id, o.level))}`)),
        el('span', {}, 'Cash after ', el('b', {}, money(me.cash - o.cost))),
      );
    };
    const pick = this.picker(p.options, update);
    const card = this.show(
      {
        label: `Build on ${tile.name}`,
        sceneColor: tileColor(p.tile),
        art: sceneArt(p.tile),
        postmark: ['Now', LEVEL_NAME[current]],
        ribbon: tile.name,
        title: '',
        sub: `Welcome back, ${me.name}. Landmarks can't be taken over.`,
        body: [pick.node, facts],
        actions: [button('BUILD', '', () => onBuild(pick.selected().level)), button('SKIP', 'coral', onSkip)],
      },
      onSkip,
    );
    card.querySelector('.postcard__title')!.append(title);
    update(pick.selected());
  }

  takeover(state: GameState, p: Pending<'TAKEOVER'>, onTake: () => void, onPass: () => void): void {
    const tile = propertyTile(p.tile);
    const owner = playerById(state, p.ownerId);
    const me = playerById(state, p.playerId);
    const level = state.properties[p.tile].level;
    this.show(
      {
        label: `Take over ${tile.name}`,
        sceneColor: tileColor(p.tile),
        art: sceneArt(p.tile),
        postmark: ['Owned by', owner.name],
        ribbon: tile.name,
        title: `Take over for ${money(p.cost)}?`,
        sub: `${owner.name} gets ${money(p.cost)} and you get ${tile.name} with its ${LEVEL_NAME[level]}.`,
        body: [el('div', { class: 'facts num' }, el('span', {}, 'Cash after ', el('b', {}, money(me.cash - p.cost))))],
        actions: [button('TAKE OVER', '', onTake), button('PASS', 'coral', onPass)],
      },
      onPass,
    );
  }

  stranded(state: GameState, p: Pending<'STRANDED'>, onRoll: () => void, onBail: () => void): void {
    const me = playerById(state, p.playerId);
    this.show({
      label: 'Stranded Island',
      sceneColor: '#f3d9a0',
      art: el('div', { class: 'stamp-wrap' }, el('div', { class: 'stamp' }, el('div', { class: 'stamp__art' }, '🏝️'))),
      postmark: ['Turns left', String(p.turnsLeft)],
      ribbon: 'Stranded Island',
      title: `${me.name} is stranded!`,
      sub: 'Roll doubles to sail away, or pay bail and roll normally.',
      actions: [button('ROLL FOR DOUBLES', '', onRoll), button(`PAY ${money(p.bail)}`, 'gold', onBail, !p.canPayBail)],
    });
  }

  /** Closes the card a player is still reading, when auto play takes over. */
  dismiss: (() => void) | null = null;

  /** Shows the drawn card; resolves when dismissed, or after a moment for bots. */
  async fortune(card: FortuneCardId, playerName: string, auto: boolean): Promise<void> {
    const text = FORTUNE_TEXT[card];
    return new Promise((resolve) => {
      const done = () => {
        this.dismiss = null;
        this.close();
        resolve();
      };
      this.show({
        label: `Fortune Card: ${text.title}`,
        className: 'fortune',
        sceneColor: '#e0a93b',
        art: el('span', { 'aria-hidden': 'true' }, FORTUNE_ICON[card]),
        ribbon: 'Fortune Card',
        title: text.title,
        sub: `${playerName}: ${text.text}`,
        actions: auto ? [] : [button('OK', '', done)],
      });
      if (auto) void sleep(1_400).then(done);
      else this.dismiss = done;
    });
  }

  /** Announces a new world event; always closes on its own so nobody has to wait. */
  async worldEvent(e: ActiveWorldEvent, round: number): Promise<void> {
    this.show({
      label: `World event: ${worldTitle(e)}`,
      className: 'fortune world',
      sceneColor: '#2f9fd8',
      art: el('span', { 'aria-hidden': 'true' }, WORLD_ICON[e.id]),
      ribbon: 'World Event',
      title: worldTitle(e),
      sub: `${WORLD_TEXT[e.id].text} Lasts ${e.until - round + 1} rounds.`,
      actions: [],
    });
    await sleep(2_000);
    this.close();
  }

  gameOver(state: GameState, onAgain: () => void, onSetup: () => void): void {
    const winner = playerById(state, state.winner!.playerId);
    const ranking = [...state.players].sort((a, b) => Number(a.bankrupt) - Number(b.bankrupt) || netWorth(state, b) - netWorth(state, a));
    this.show({
      label: `${winner.name} wins`,
      sceneColor: '#12a39a',
      art: el('div', { class: 'winner__token', 'aria-hidden': 'true' }, TOKEN_EMOJI[winner.token]),
      postmark: ['Round', String(state.round)],
      ribbon: 'Winner',
      title: `${winner.name} wins!`,
      sub: WIN_TEXT[state.winner!.reason],
      body: [
        el(
          'ol',
          { class: 'ranking num' },
          ...ranking.map((p) => el('li', {}, el('span', {}, `${TOKEN_EMOJI[p.token]} ${p.name}`), el('b', {}, p.bankrupt ? 'Bankrupt' : money(netWorth(state, p))))),
        ),
      ],
      actions: [button('PLAY AGAIN', '', onAgain), button('CHANGE PLAYERS', 'ghost', onSetup)],
    });
  }
}
