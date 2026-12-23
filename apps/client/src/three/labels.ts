import { rentTimes } from '../view/moments';
import { rentFor, tileAt } from '@dicenasty/engine';
import type { GameState } from '@dicenasty/engine';
import { CORNER_ICON, TOKEN_COLOR, WONDER_ICON, money } from '../format';
import { el } from '../view/dom';
import { FLAG_URL } from '../view/flags';
import { TILE_RECTS } from './layout';
import { LOT } from './textures';

/** Label boxes are laid out at this many CSS pixels per board unit, then mapped onto the tile. */
const PX_PER_UNIT = 100;

/** How far a corner's name plate lies from the middle of its tile, toward the camera. */
const CORNER_LABEL = 0.52;

type Project = (x: number, y: number, z: number) => { x: number; y: number };

interface Label {
  root: HTMLElement;
  name: HTMLElement;
  price: HTMLElement | null;
  key: string;
}

/**
 * Tile names and prices as HTML over the canvas. Text drawn into a texture gets minified and mip-blurred on a
 * tilted board; the browser rasterises these at screen resolution, so they stay sharp at any size and DPI.
 * They sit on the camera-side half of each tile, the part buildings never cover.
 */
export class TileLabels {
  readonly el = el('div', { class: 'tile-labels', 'aria-hidden': 'true' });
  private readonly labels: Label[] = [];

  constructor() {
    for (const rect of TILE_RECTS) {
      const tile = tileAt(rect.index);
      const corner = rect.side === 'corner';
      const name = el('b', { class: 'tile-label__name' }, tile.name);
      let price: HTMLElement | null = null;
      const children: (HTMLElement | null)[] = [];
      // Card order from its top (the colour strip) down: flag or icon, name, price.
      if (tile.kind === 'country') children.push(el('img', { class: 'tile-label__flag', src: FLAG_URL[tile.flag], alt: '' }));
      else if (tile.kind === 'wonder') children.push(el('span', { class: 'tile-label__icon' }, WONDER_ICON[tile.id]));
      else if (!corner) children.push(el('span', { class: 'tile-label__icon' }, CORNER_ICON[tile.kind]));
      children.push(name);
      if (tile.kind === 'country' || tile.kind === 'wonder') {
        price = el('span', { class: 'tile-label__price' });
        children.push(price);
      }
      const root = el('div', { class: `tile-label${corner ? ` tile-label--corner tile-label--${tile.kind}` : ' tile-label--flat'}` }, ...children);
      this.el.append(root);
      this.labels.push({ root, name, price, key: '' });
    }
  }

  update(state: GameState, pickable: Set<number>): void {
    this.labels.forEach((label, index) => {
      label.root.classList.toggle('is-dim', pickable.size > 0 && !pickable.has(index));
      if (!label.price) return;
      const prop = state.properties[index];
      // The monument itself takes the place of its little picture.
      label.root.classList.toggle('is-built', !!prop && tileAt(index).kind === 'wonder');
      const owner = prop ? state.players.find((p) => p.id === prop.owner) : undefined;
      const tile = tileAt(index);
      const value = prop ? rentFor(state, index) : 'price' in tile ? tile.price : 0;
      const times = rentTimes(state, index);
      const key = `${value}|${owner?.token ?? ''}|${times}`;
      if (key === label.key) return;
      label.key = key;
      label.price.replaceChildren(money(value), ...(times > 1 ? [el('b', {}, `×${times}`)] : []));
      label.price.classList.toggle('is-rent', !!owner);
      if (owner) label.price.style.setProperty('--owner', TOKEN_COLOR[owner.token]);
    });
  }

  /**
   * Lays each card label flat on its tile's camera-side half: an affine map from the label box to the
   * projected tile, so text follows the card (top toward the colour strip) yet stays browser-sharp.
   */
  /** Places every label; `refit` also re-measures long names, which only matters when the board size changes. */
  layout(project: Project, refit = true): void {
    const Y = 0.23;
    const at = (p: { x: number; z: number }) => project(p.x, Y, p.z);
    TILE_RECTS.forEach((rect, i) => {
      const label = this.labels[i];
      const style = label.root.style;
      if (refit) label.name.style.fontSize = '';
      const row = rect.side === 'top' || rect.side === 'bottom';
      // Label centre: shifted from the tile centre toward the camera (+z on rows, +x on columns).
      const cx = rect.x + (rect.side === 'left' || rect.side === 'right' ? (rect.w * LOT) / 2 : 0);
      const cz = rect.z + (row ? (rect.d * LOT) / 2 : 0);
      if (rect.side === 'corner') {
        // A plate near the point closest to the camera, in front of the tokens and what stands behind them.
        const near = CORNER_LABEL * Math.SQRT1_2;
        const p = project(cx + near, Y, cz + near);
        const q = project(cx + near + Math.SQRT1_2, Y, cz + near - Math.SQRT1_2);
        style.left = `${p.x}px`;
        style.top = `${p.y}px`;
        style.setProperty('--u', `${Math.hypot(q.x - p.x, q.y - p.y)}px`);
        return;
      }
      // Card axes on the board: right runs along the edge, up points away from the camera.
      const right = row ? { x: 1, z: 0 } : { x: 0, z: -1 };
      const up = row ? { x: 0, z: -1 } : { x: -1, z: 0 };
      const along = row ? rect.w : rect.d;
      const depth = (row ? rect.d : rect.w) * (1 - LOT);
      const W = along * PX_PER_UNIT;
      const H = depth * PX_PER_UNIT;
      const topLeft = { x: cx - (right.x * along) / 2 + (up.x * depth) / 2, z: cz - (right.z * along) / 2 + (up.z * depth) / 2 };
      const o = at(topLeft);
      const r = at({ x: topLeft.x + right.x * along, z: topLeft.z + right.z * along });
      const d = at({ x: topLeft.x - up.x * depth, z: topLeft.z - up.z * depth });
      style.width = `${W}px`;
      style.height = `${H}px`;
      style.transform = `matrix(${(r.x - o.x) / W}, ${(r.y - o.y) / W}, ${(d.x - o.x) / H}, ${(d.y - o.y) / H}, ${o.x}, ${o.y})`;
    });
    if (!refit) return;
    // Long single words shrink until they fit their label width (after the browser has laid them out).
    setTimeout(() => {
      for (const label of this.labels) {
        const name = label.name;
        let size = parseFloat(getComputedStyle(name).fontSize);
        const root = label.root;
        while ((name.scrollWidth > root.clientWidth || root.scrollHeight > root.clientHeight + 1) && size > 7) {
          size -= 0.5;
          name.style.fontSize = `${size}px`;
        }
      }
    }, 0);
  }
}
