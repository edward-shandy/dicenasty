import { sound } from '../audio/sound';
import { BOARD, TILE_COUNT, isCountry, rentFor } from '@dicenasty/engine';
import type { DieId, GameState, PlayerId, Tile } from '@dicenasty/engine';
import { CORNER_ICON, LEVEL_MARK, LEVEL_NAME, TOKEN_COLOR, TOKEN_EMOJI, WONDER_ICON, money, tileColor } from '../format';
import { CORNER_COLOR, cornerUrl, isCorner as corner } from './corners';
import { DiceView } from './dice';
import { face } from './feelings';
import { el, reducedMotion, scaled, sleep } from './dom';
import type { BoardRenderer } from './renderer';
import { FLAG_URL } from './flags';
import { rentTimes, setTiles } from './moments';
import { say } from '../i18n';

/** Grid row/column (1-based, 9×9) for a tile; START is bottom-right and play runs clockwise. */
export function gridCell(index: number): { row: number; col: number } {
  if (index === 0) return { row: 9, col: 9 };
  if (index < 8) return { row: 9, col: 9 - index };
  if (index === 8) return { row: 9, col: 1 };
  if (index < 16) return { row: 9 - (index - 8), col: 1 };
  if (index === 16) return { row: 1, col: 1 };
  if (index < 24) return { row: 1, col: 1 + (index - 16) };
  if (index === 24) return { row: 1, col: 9 };
  return { row: 1 + (index - 24), col: 9 };
}

const sideOf = (index: number): 'left' | 'right' | null =>
  index > 8 && index < 16 ? 'left' : index > 24 ? 'right' : null;

/** Offsets for up to four tokens sharing a tile, as fractions of the tile size. */
const CLUSTER = [
  [-0.2, -0.16],
  [0.2, -0.16],
  [-0.2, 0.2],
  [0.2, 0.2],
];

export class BoardView implements BoardRenderer {
  readonly el: HTMLElement;
  readonly center: HTMLElement;
  readonly dice = new DiceView();
  private readonly tiles: HTMLElement[] = [];
  private readonly tokens = new Map<PlayerId, HTMLElement>();
  /** Where each token is drawn; lags behind the game state while a move animates. */
  readonly shownAt = new Map<PlayerId, number>();
  onTileClick: (index: number, sure: boolean) => void = () => {};
  onTileInspect: (index: number) => void = () => {};

  constructor() {
    this.el = el('div', { class: 'board', role: 'grid', 'aria-label': say('Game board') });
    for (const tile of BOARD) this.el.append(this.buildTile(tile));
    this.center = el('div', { class: 'center' });
    this.el.append(this.center);
    new ResizeObserver(() => this.layoutTokens()).observe(this.el);
  }

  private buildTile(tile: Tile): HTMLElement {
    const { row, col } = gridCell(tile.index);
    const side = sideOf(tile.index);
    const isCorner = tile.index % 8 === 0;
    const node = el('div', {
      class: ['tile', isCorner && 'tile--corner', tile.kind === 'start' && 'tile--start', side && 'tile--side', side && `tile--${side}`],
      style: `grid-row:${row};grid-column:${col};--group:${corner(tile.kind) ? CORNER_COLOR[tile.kind] : tileColor(tile.index)}`,
      'data-tile': String(tile.index),
    });
    const activate = () => {
      if (node.classList.contains('is-pickable')) this.onTileClick(tile.index, true);
      else if (!node.classList.contains('is-dim')) this.onTileInspect(tile.index);
    };
    node.addEventListener('click', activate);
    node.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        activate();
      }
    });

    const art =
      tile.kind === 'country'
        ? el('img', { class: 'tile__flag', src: FLAG_URL[tile.flag], alt: '' })
        : corner(tile.kind)
          ? el('img', { class: ['tile__scene', `tile__scene--${tile.kind}`], src: cornerUrl(tile.kind, true), alt: '' })
          : el('span', { class: 'tile__icon', 'aria-hidden': 'true' }, tile.kind === 'wonder' ? WONDER_ICON[tile.id] : CORNER_ICON[tile.kind]);
    const name = tile.name;
    // The longest word sets the size of the name, so it always fits across the tile.
    const letters = Math.max(...name.split(' ').map((w) => w.length));
    const text = el('div', {}, el('div', { class: 'tile__name', style: `--letters:${letters}` }, name));
    if (tile.kind === 'country' || tile.kind === 'wonder') text.append(el('div', { class: 'tile__price num' }, money(tile.price)));
    node.append(art, text, el('span', { class: 'tile__level' }), el('span', { class: 'tile__festival' }));
    this.tiles[tile.index] = node;
    return node;
  }

  tileEl(index: number): HTMLElement {
    return this.tiles[index];
  }

  render(state: GameState, pickable: number[] = []): void {
    const owners = new Map(state.players.map((p) => [p.id, p]));
    const sets = setTiles(state);
    for (const tile of BOARD) {
      const node = this.tiles[tile.index];
      const prop = state.properties[tile.index];
      const owner = prop && owners.get(prop.owner);
      node.classList.toggle('is-owned', !!owner);
      node.classList.toggle('is-set', sets.has(tile.index));
      node.style.setProperty('--owner', owner ? TOKEN_COLOR[owner.token] : 'transparent');
      node.classList.toggle('is-pickable', pickable.includes(tile.index));
      node.classList.toggle('is-dim', pickable.length > 0 && !pickable.includes(tile.index));
      node.tabIndex = pickable.length === 0 || pickable.includes(tile.index) ? 0 : -1;

      const price = node.querySelector('.tile__price');
      if (price && (tile.kind === 'country' || tile.kind === 'wonder')) price.textContent = money(prop ? rentFor(state, tile.index) : tile.price);
      node.querySelector('.tile__level')!.textContent = prop && isCountry(tile) ? LEVEL_MARK[prop.level] : '';
      node.querySelector('.tile__festival')!.textContent = rentTimes(state, tile.index) > 1 ? `×${rentTimes(state, tile.index)}` : '';
      node.title = describeTile(state, tile);
    }
    this.renderTokens(state);
  }

  private renderTokens(state: GameState): void {
    for (const p of state.players) {
      let token = this.tokens.get(p.id);
      if (!token) {
        token = el('div', { class: 'token', style: `--pc:${TOKEN_COLOR[p.token]}` }, el('div', { class: 'token__body' }, p.gear?.hero ? face(p.gear.hero) : TOKEN_EMOJI[p.token]));
        token.setAttribute('aria-label', p.name);
        this.el.append(token);
        this.tokens.set(p.id, token);
      }
      if (!this.shownAt.has(p.id)) this.shownAt.set(p.id, p.position);
      token.classList.toggle('is-turn', !state.winner && state.players[state.current].id === p.id);
      token.classList.toggle('is-out', p.bankrupt);
    }
    this.layoutTokens();
  }

  /** Positions every visible token at its shown tile, clustering tokens that share one. */
  layoutTokens(): void {
    const byTile = new Map<number, PlayerId[]>();
    for (const [id, pos] of this.shownAt) {
      if (this.tokens.get(id)?.classList.contains('is-out')) continue;
      byTile.set(pos, [...(byTile.get(pos) ?? []), id]);
    }
    for (const [pos, ids] of byTile) {
      const tile = this.tiles[pos];
      const size = Math.min(tile.offsetWidth, tile.offsetHeight);
      ids.forEach((id, i) => {
        const [dx, dy] = ids.length === 1 ? [0, 0] : CLUSTER[i];
        const token = this.tokens.get(id)!;
        token.style.left = `${tile.offsetLeft + tile.offsetWidth / 2 + dx * size}px`;
        token.style.top = `${tile.offsetTop + tile.offsetHeight / 2 + dy * size}px`;
      });
    }
  }

  /** Walks a token tile by tile from where it is shown to `to`. */
  private gone = false;

  dispose(): void {
    this.gone = true;
  }

  async walk(playerId: PlayerId, to: number, onStart?: () => Promise<void>): Promise<void> {
    const hop = reducedMotion() ? 30 : 170;
    let pos = this.shownAt.get(playerId) ?? 0;
    const body = this.tokens.get(playerId)?.firstElementChild as HTMLElement | null;
    while (pos !== to && !this.gone) {
      pos = (pos + 1) % TILE_COUNT;
      this.shownAt.set(playerId, pos);
      this.layoutTokens();
      body?.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-45%)' }, { transform: 'translateY(0)' }], {
        duration: scaled(hop),
        easing: 'ease-out',
      });
      sound.play('hop');
      await sleep(hop);
      this.tiles[pos].classList.remove('is-ahead');
      if (pos === 0 && onStart && !this.gone) await onStart();
    }
  }

  /** Jumps a token straight to a tile (Jet Travel, Fortune Cards, the island). */
  async fly(playerId: PlayerId, to: number): Promise<void> {
    const token = this.tokens.get(playerId);
    const ms = reducedMotion() ? 30 : 260;
    token?.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(0.2)', opacity: 0 }], { duration: scaled(ms), fill: 'forwards' });
    await sleep(ms);
    this.shownAt.set(playerId, to);
    this.layoutTokens();
    token?.animate([{ transform: 'scale(0.2)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: scaled(ms), fill: 'forwards' });
    await sleep(ms);
  }

  rollDice(values: [number, number], die?: DieId): Promise<void> {
    sound.play('dice');
    return this.dice.roll(values, die);
  }

  target(tile: number | null, color = '#ffc61a', path: number[] = []): void {
    this.tiles.forEach((node, i) => {
      node.classList.toggle('is-target', i === tile);
      node.classList.toggle('is-ahead', path.includes(i));
      if (i === tile) node.style.setProperty('--target', color);
    });
  }

  pin(index: number, node: HTMLElement): () => void {
    const tile = this.tiles[index];
    this.el.append(node);
    const x = tile.offsetLeft + tile.offsetWidth / 2;
    const half = node.offsetWidth / 2;
    node.style.translate = `${Math.min(Math.max(x, half), this.el.clientWidth - half)}px ${Math.max(node.offsetHeight, tile.offsetTop + tile.offsetHeight * 0.3)}px`;
    return () => node.remove();
  }

  beam(tile: number): void {
    this.flash(tile);
  }

  fountain(tile: number): void {
    this.flash(tile);
  }

  /** The flat board shows money through the player cards instead. */
  coins(): void {}

  confetti(tile: number): void {
    this.flash(tile);
  }

  flash(index: number): void {
    const tile = this.tiles[index];
    tile.classList.remove('is-flash');
    void tile.offsetWidth;
    tile.classList.add('is-flash');
  }
}

function describeTile(state: GameState, tile: Tile): string {
  if (tile.kind !== 'country' && tile.kind !== 'wonder') return tile.name;
  const prop = state.properties[tile.index];
  if (!prop) return say`${tile.name}: for sale, ${money(tile.price)}`;
  const owner = state.players.find((p) => p.id === prop.owner)?.name;
  const level = isCountry(tile) ? `, ${LEVEL_NAME[prop.level]}` : '';
  return say`${tile.name}: owned by ${owner}${level}, rent ${money(rentFor(state, tile.index))}`;
}
