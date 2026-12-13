import { rentFor, tileAt } from '@dicenasty/engine';
import type { GameState } from '@dicenasty/engine';
import { CORNER_ICON, TOKEN_COLOR, money } from '../format';
import { el } from '../view/dom';
import { FLAG_URL } from '../view/flags';
import { TILE_RECTS } from './layout';
import { LOT } from './textures';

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
      const name = el('b', { class: 'tile-label__name' }, tile.kind === 'start' ? 'GO' : tile.name);
      let price: HTMLElement | null = null;
      const children: (HTMLElement | null)[] = [];
      if (tile.kind !== 'country' && tile.kind !== 'wonder' && tile.kind !== 'start') children.push(el('span', { class: 'tile-label__icon' }, CORNER_ICON[tile.kind]));
      children.push(name);
      if (tile.kind === 'country' || tile.kind === 'wonder') {
        price = el('span', { class: 'tile-label__price' });
        children.push(el('span', { class: 'tile-label__row' }, tile.kind === 'country' ? el('img', { class: 'tile-label__flag', src: FLAG_URL[tile.flag], alt: '' }) : null, price));
      }
      const root = el('div', { class: `tile-label${corner ? ' tile-label--corner' : ''}${tile.kind === 'start' ? ' tile-label--start' : ''}` }, ...children);
      this.el.append(root);
      this.labels.push({ root, name, price, key: '' });
    }
  }

  update(state: GameState, pickable: Set<number>): void {
    this.labels.forEach((label, index) => {
      label.root.classList.toggle('is-dim', pickable.size > 0 && !pickable.has(index));
      if (!label.price) return;
      const prop = state.properties[index];
      const owner = prop ? state.players.find((p) => p.id === prop.owner) : undefined;
      const tile = tileAt(index);
      const value = prop ? rentFor(state, index) : 'price' in tile ? tile.price : 0;
      const key = `${value}|${owner?.token ?? ''}|${prop?.festival ?? 0}`;
      if (key === label.key) return;
      label.key = key;
      label.price.textContent = money(value) + (prop?.festival ? ` ×${2 ** prop.festival}` : '');
      label.price.style.color = owner ? TOKEN_COLOR[owner.token] : '';
    });
  }

  /** Pins each label to its tile and sizes it to how big that tile appears on screen. */
  layout(project: Project): void {
    TILE_RECTS.forEach((rect, i) => {
      const label = this.labels[i];
      // Centre of the label half: shifted from the tile centre toward the camera (+z on rows, +x on columns).
      let x = rect.x;
      let z = rect.z;
      if (rect.side === 'top' || rect.side === 'bottom') z += (rect.d * LOT) / 2;
      if (rect.side === 'left' || rect.side === 'right') x += (rect.w * LOT) / 2;
      const p = project(x, 0.23, z);
      // Pixels per world unit along the screen-right direction at this spot (perspective shrinks far tiles).
      const q = project(x + Math.SQRT1_2, 0.23, z - Math.SQRT1_2);
      const unit = Math.hypot(q.x - p.x, q.y - p.y);
      const style = label.root.style;
      style.left = `${p.x}px`;
      style.top = `${p.y}px`;
      style.setProperty('--u', `${unit}px`);
      label.name.style.fontSize = '';
    });
    // Long single words shrink until they fit their label width (after the browser has laid them out).
    setTimeout(() => {
      for (const label of this.labels) {
        const name = label.name;
        let size = parseFloat(getComputedStyle(name).fontSize);
        const limit = label.root.clientWidth;
        while (name.scrollWidth > limit && size > 7) {
          size -= 0.5;
          name.style.fontSize = `${size}px`;
        }
      }
    }, 0);
  }
}
