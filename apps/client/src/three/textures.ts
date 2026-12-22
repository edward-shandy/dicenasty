import * as THREE from 'three';
import type { GameState } from '@dicenasty/engine';
import { tileAt } from '@dicenasty/engine';
import { CARD_TINT, TOKEN_COLOR, tileColor } from '../format';
import { FLAG_URL } from '../view/flags';
import type { TileRect } from './layout';

const PX = 200;
const EMOJI_FONT = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
const CREAM = '#fff6e2';

/**
 * Share of the tile kept clear for buildings. The lot is always on the part of the tile farther from the
 * camera (which looks from the START corner, +x +z), so a building never stands in front of its own label:
 * that is the canvas top on row tiles and the canvas left on column tiles.
 */
export const LOT = 0.36;

const flagImages = new Map<string, HTMLImageElement>();

/** Loads each flag SVG once; resolves when the image can be drawn. */
export function loadFlag(code: string): Promise<HTMLImageElement> {
  let img = flagImages.get(code);
  if (!img) {
    img = new Image();
    img.src = FLAG_URL[code];
    flagImages.set(code, img);
  }
  const ready = img;
  return ready.complete && ready.naturalWidth ? Promise.resolve(ready) : new Promise((resolve) => ready.addEventListener('load', () => resolve(ready), { once: true }));
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** Draws one tile's top face; redraws only when what it shows has changed. */
export class TileFace {
  readonly texture: THREE.CanvasTexture;
  private readonly canvas = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D;
  private key = '';

  constructor(readonly rect: TileRect) {
    this.canvas.width = Math.round(rect.w * PX);
    this.canvas.height = Math.round(rect.d * PX);
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 16;
  }

  update(state: GameState, force = false): void {
    const prop = state.properties[this.rect.index];
    const owner = prop ? state.players.find((p) => p.id === prop.owner) : undefined;
    const key = owner?.token ?? '';
    if (key === this.key && !force) return;
    this.key = key;
    this.draw(owner ? TOKEN_COLOR[owner.token] : null);
    this.texture.needsUpdate = true;
  }

  private draw(ownerColor: string | null): void {
    const { ctx, canvas, rect } = this;
    const W = canvas.width;
    const H = canvas.height;
    const unit = Math.min(W, H);
    // The card has round corners; what shows past them is the top of the stone it lies on.
    ctx.fillStyle = '#ead2a0';
    ctx.fillRect(0, 0, W, H);

    const tile = tileAt(rect.index);
    if (tile.kind === 'start') {
      drawStart(ctx, W, H);
      return;
    }
    // Base card: cream for countries, a light wash of its own colour for Wonders and special tiles.
    ctx.fillStyle = CARD_TINT[tile.kind] ?? CREAM;
    roundRect(ctx, 0, 0, W, H, unit * 0.08);
    ctx.fill();
    if (tile.kind === 'country') {
      // The whole card takes its group colour, deepest at the strip, so sets read from across the board.
      const row = rect.side === 'bottom' || rect.side === 'top';
      const g = ctx.createLinearGradient(0, 0, row ? 0 : W, row ? H : 0);
      g.addColorStop(0, tileColor(rect.index) + 'e0');
      g.addColorStop(0.5, tileColor(rect.index) + '66');
      g.addColorStop(1, tileColor(rect.index) + '40');
      ctx.fillStyle = g;
      ctx.fill();
    }
    if (tile.kind === 'wonder') {
      ctx.fillStyle = tileColor(rect.index) + '40';
      ctx.fill();
    }
    if (ownerColor) {
      ctx.fillStyle = ownerColor + '2a';
      ctx.fill();
    }

    // The group strip tops every card: it runs along the edge farthest from the camera, past the building lot.
    const strip = tileColor(rect.index);
    const stripSize = unit * (tile.kind === 'wonder' ? 0.22 : 0.18);
    if (rect.side !== 'corner' && strip !== 'transparent') {
      ctx.fillStyle = strip;
      if (rect.side === 'bottom' || rect.side === 'top') ctx.fillRect(0, 0, W, stripSize);
      else ctx.fillRect(0, 0, stripSize, H);
    }
    // Names, prices and icons are HTML labels (see labels.ts), so the texture only carries the card itself.

    if (ownerColor) {
      ctx.strokeStyle = ownerColor;
      ctx.lineWidth = unit * 0.06;
      roundRect(ctx, ctx.lineWidth / 2, ctx.lineWidth / 2, W - ctx.lineWidth, H - ctx.lineWidth, unit * 0.07);
      ctx.stroke();
    }
  }
}

/**
 * The START corner: a sunburst card with the word read straight on from the camera and an arrow
 * toward the first country (-x). Text sits on the camera-side half, clear of the tokens gathered in the middle.
 */
function drawStart(ctx: CanvasRenderingContext2D, W: number, H: number): void {
  const unit = Math.min(W, H);
  ctx.save();
  roundRect(ctx, 0, 0, W, H, unit * 0.08);
  ctx.clip();
  const glow = ctx.createRadialGradient(W * 0.5, H * 0.5, unit * 0.05, W * 0.5, H * 0.5, unit * 0.75);
  glow.addColorStop(0, '#ffe066');
  glow.addColorStop(0.55, '#ffb22e');
  glow.addColorStop(1, '#ff6a3d');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  for (let k = 0; k < 16; k += 2) {
    const a0 = (k / 16) * Math.PI * 2;
    const a1 = ((k + 1) / 16) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(W / 2, H / 2);
    ctx.arc(W / 2, H / 2, unit, a0, a1);
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = unit * 0.035;
  roundRect(ctx, unit * 0.05, unit * 0.05, W - unit * 0.1, H - unit * 0.1, unit * 0.06);
  ctx.stroke();

  // Arrow along the outer edge toward tile 1.
  ctx.fillStyle = '#e3001b';
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = unit * 0.025;
  const ay = H * 0.86;
  ctx.beginPath();
  ctx.moveTo(W * 0.1, ay);
  ctx.lineTo(W * 0.3, ay - unit * 0.1);
  ctx.lineTo(W * 0.3, ay - unit * 0.045);
  ctx.lineTo(W * 0.62, ay - unit * 0.045);
  ctx.lineTo(W * 0.62, ay + unit * 0.045);
  ctx.lineTo(W * 0.3, ay + unit * 0.045);
  ctx.lineTo(W * 0.3, ay + unit * 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // The word, turned -45° so it runs level across the screen, in the corner nearest the camera.
  ctx.save();
  ctx.translate(W * 0.71, H * 0.71);
  ctx.rotate(-Math.PI / 4);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `${unit * 0.2}px "Lilita One", sans-serif`;
  ctx.lineJoin = 'round';
  ctx.lineWidth = unit * 0.04;
  ctx.strokeStyle = '#1d2b4f';
  ctx.strokeText('START', 0, 0);
  ctx.fillStyle = '#fff';
  ctx.fillText('START', 0, 0);
  ctx.restore();
}

/** A square canvas texture with one emoji, for token sprites and effects. */
export function emojiTexture(emoji: string, size = 128): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `${size * 0.8}px ${EMOJI_FONT}`;
  ctx.fillText(emoji, size / 2, size * 0.54);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const PIPS: Record<number, [number, number][]> = {
  1: [[0.5, 0.5]],
  2: [[0.27, 0.27], [0.73, 0.73]],
  3: [[0.27, 0.27], [0.5, 0.5], [0.73, 0.73]],
  4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
  5: [[0.27, 0.27], [0.73, 0.27], [0.5, 0.5], [0.27, 0.73], [0.73, 0.73]],
  6: [[0.27, 0.25], [0.73, 0.25], [0.27, 0.5], [0.73, 0.5], [0.27, 0.75], [0.73, 0.75]],
};

/** One face of an ivory die with sunken pips: a shaded colour map plus a bump map that carves each pip. */
export function dieFaceTextures(value: number): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 256;
  const make = () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    return { canvas, ctx: canvas.getContext('2d')! };
  };
  const colour = make();
  const bump = make();
  const body = colour.ctx.createRadialGradient(size * 0.42, size * 0.4, size * 0.1, size / 2, size / 2, size * 0.72);
  body.addColorStop(0, '#fffdf8');
  body.addColorStop(1, '#efe8da');
  colour.ctx.fillStyle = body;
  colour.ctx.fillRect(0, 0, size, size);
  bump.ctx.fillStyle = '#fff';
  bump.ctx.fillRect(0, 0, size, size);
  const red = value === 1;
  const r = size * (red ? 0.125 : 0.085);
  for (const [px, py] of PIPS[value]) {
    const x = px * size;
    const y = py * size;
    const dish = colour.ctx.createRadialGradient(x + r * 0.25, y + r * 0.3, r * 0.1, x, y, r);
    dish.addColorStop(0, red ? '#d3141f' : '#141b2e');
    dish.addColorStop(0.75, red ? '#b00d17' : '#0b1020');
    dish.addColorStop(1, red ? '#7d0610' : '#05070d');
    colour.ctx.fillStyle = dish;
    colour.ctx.beginPath();
    colour.ctx.arc(x, y, r, 0, Math.PI * 2);
    colour.ctx.fill();
    // A thin bright lip where the pip meets the face, as on a drilled and painted die.
    colour.ctx.strokeStyle = 'rgb(255 255 255 / 0.55)';
    colour.ctx.lineWidth = size * 0.008;
    colour.ctx.beginPath();
    colour.ctx.arc(x, y, r + size * 0.004, Math.PI * 0.15, Math.PI * 0.95);
    colour.ctx.stroke();
    const depth = bump.ctx.createRadialGradient(x, y, 0, x, y, r * 1.05);
    depth.addColorStop(0, '#000');
    depth.addColorStop(0.7, '#333');
    depth.addColorStop(1, '#fff');
    bump.ctx.fillStyle = depth;
    bump.ctx.beginPath();
    bump.ctx.arc(x, y, r * 1.05, 0, Math.PI * 2);
    bump.ctx.fill();
  }
  const map = new THREE.CanvasTexture(colour.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return { map, bump: new THREE.CanvasTexture(bump.canvas) };
}
