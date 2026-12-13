import { FORTUNE_TEXT, isCountry, netWorth, playerById, propertyTile, rentFor } from '@dicenasty/engine';
import type { BuildOption, FortuneCardId, GameState, Level, PendingDecision, PlayerId } from '@dicenasty/engine';
import { LEVEL_ICON, LEVEL_NAME, TOKEN_EMOJI, WIN_TEXT, WONDER_ICON, money, tileColor } from '../format';
import { el, sleep } from './dom';
import { FLAG_URL } from './flags';

type Pending<T extends PendingDecision['type']> = Extract<PendingDecision, { type: T }>;

const FORTUNE_ICON: Record<FortuneCardId, string> = {
  TAX_REFUND: '💵',
  BONUS_SALARY: '💼',
  TRAVEL_TICKET: '🎫',
  STORM: '⛈️',
  SHIELD: '🛡️',
  FREE_UPGRADE: '🏗️',
  DONATION: '🎁',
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

function stampArt(tile: number): HTMLElement {
  const t = propertyTile(tile);
  const art = isCountry(t)
    ? el('div', { class: 'stamp__art', style: `background-image:url("${FLAG_URL[t.flag]}")`, role: 'img', 'aria-label': `Flag of ${t.name}` })
    : el('div', { class: 'stamp__art', role: 'img', 'aria-label': t.name }, WONDER_ICON[t.id]);
  return el('div', { class: 'stamp-wrap' }, el('div', { class: 'stamp' }, art));
}

const button = (label: string, variant: '' | 'coral' | 'gold' | 'ghost', onClick: () => void, disabled = false): HTMLButtonElement => {
  const b = el('button', { class: ['btn', variant && `btn--${variant}`], type: 'button' }, label);
  b.disabled = disabled;
  b.addEventListener('click', onClick);
  return b;
};

export class Popups {
  private modal: HTMLElement | null = null;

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
    const card = el(
      'div',
      { class: ['postcard', spec.className], role: 'dialog', 'aria-modal': 'true', 'aria-label': spec.label },
      el(
        'div',
        { class: 'postcard__scene', style: `--group:${spec.sceneColor}` },
        spec.art,
        spec.postmark ? el('div', { class: 'postmark' }, el('span', {}, spec.postmark[0]), el('strong', { class: 'num' }, spec.postmark[1])) : null,
      ),
      el('div', { class: 'ribbon' }, spec.ribbon),
      el('h2', { class: 'postcard__title num' }, spec.title),
      spec.sub ? el('p', { class: 'postcard__sub' }, spec.sub) : null,
      ...(spec.body ?? []),
      el('div', { class: 'postcard__actions' }, ...spec.actions),
    );
    const modal = el('div', { class: 'modal' }, card);
    modal.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && onEscape) onEscape();
    });
    this.host.append(modal);
    this.modal = modal;
    (spec.actions.find((a) => !(a as HTMLButtonElement).disabled) as HTMLElement | undefined)?.focus();
    return card;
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
        art: stampArt(p.tile),
        postmark: ['Land price', money(tile.price)],
        ribbon: tile.name,
        title: '',
        sub: isCountry(tile) ? `${me.name}, pick how much to build right away.` : `${me.name}, Wonders can't be built on or taken over.`,
        body: [p.options.length > 1 ? pick.node : el('span'), facts],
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
        art: stampArt(p.tile),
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
        art: stampArt(p.tile),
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

  /** Shows the drawn card; resolves when dismissed, or after a moment for bots. */
  async fortune(card: FortuneCardId, playerName: string, auto: boolean): Promise<void> {
    const text = FORTUNE_TEXT[card];
    return new Promise((resolve) => {
      const done = () => {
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
    });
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
