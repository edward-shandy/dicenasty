import * as THREE from 'three';
import type { GameState } from '@dicenasty/engine';
import { TOKEN_COLOR, tileColor } from '../format';
import { FLAG_URL } from '../view/flags';
import type { TileRect } from './layout';

const PX = 200;
const EMOJI_FONT = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
const INK = '#1d2b4f';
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
    ctx.clearRect(0, 0, W, H);

    // Base card, tinted when owned.
    ctx.fillStyle = CREAM;
    roundRect(ctx, 0, 0, W, H, unit * 0.08);
    ctx.fill();
    if (ownerColor) {
      ctx.fillStyle = ownerColor + '2a';
      ctx.fill();
    }

    // The coloured group strip runs along the inner edge.
    const strip = tileColor(rect.index);
    const stripSize = unit * 0.13;
    if (rect.side !== 'corner' && strip !== 'transparent') {
      ctx.fillStyle = strip;
      if (rect.side === 'bottom') ctx.fillRect(0, 0, W, stripSize);
      if (rect.side === 'top') ctx.fillRect(0, H - stripSize, W, stripSize);
      if (rect.side === 'left') ctx.fillRect(W - stripSize, 0, stripSize, H);
      if (rect.side === 'right') ctx.fillRect(0, 0, stripSize, H);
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

export function dieFaceTexture(value: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = value === 1 ? '#e5484d' : INK;
  for (const [x, y] of PIPS[value]) {
    ctx.beginPath();
    ctx.arc(x * size, y * size, size * (value === 1 ? 0.13 : 0.095), 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
