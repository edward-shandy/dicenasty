import { TILE_COUNT } from '@dicenasty/engine';
import { gridCell } from '../view/board';

/** World units: a regular tile is 1 wide, corners and the long side of edge tiles are CORNER. */
export const CORNER = 1.45;
export const GAP = 0.06;
export const BOARD_SIZE = CORNER * 2 + 7 + GAP * 8;
export const TILE_HEIGHT = 0.22;

export type Side = 'bottom' | 'left' | 'top' | 'right' | 'corner';

export interface TileRect {
  index: number;
  /** Centre on the board plane; +x is right and +z is towards the camera. */
  x: number;
  z: number;
  /** Size along x and along z. */
  w: number;
  d: number;
  side: Side;
}

/** Start of each grid column/row (1-based) and its size, mirroring the 2D CSS grid. */
function track(n: number): { start: number; size: number } {
  const size = n === 1 || n === 9 ? CORNER : 1;
  let start = -BOARD_SIZE / 2;
  for (let i = 1; i < n; i++) start += (i === 1 ? CORNER : 1) + GAP;
  return { start, size };
}

export function sideOf(index: number): Side {
  if (index % 8 === 0) return 'corner';
  return (['bottom', 'left', 'top', 'right'] as const)[Math.floor(index / 8)];
}

export function tileRect(index: number): TileRect {
  const { row, col } = gridCell(index);
  const c = track(col);
  const r = track(row);
  return { index, x: c.start + c.size / 2, z: r.start + r.size / 2, w: c.size, d: r.size, side: sideOf(index) };
}

export const TILE_RECTS: readonly TileRect[] = Array.from({ length: TILE_COUNT }, (_, i) => tileRect(i));

/** Unit vector from a tile towards the board centre, used to place buildings on the inner edge. */
export function inward(rect: TileRect): { x: number; z: number } {
  switch (rect.side) {
    case 'bottom':
      return { x: 0, z: -1 };
    case 'top':
      return { x: 0, z: 1 };
    case 'left':
      return { x: 1, z: 0 };
    case 'right':
      return { x: -1, z: 0 };
    case 'corner':
      return { x: -Math.sign(rect.x), z: -Math.sign(rect.z) };
  }
}

export const SEA_Y = -0.45;
