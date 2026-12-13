import { describe, expect, it } from 'vitest';
import { TILE_COUNT } from '@dicenasty/engine';
import { aimAt, gaugeAt } from '../src/view/dice';
import { gridCell } from '../src/view/board';

describe('roll gauge', () => {
  it('a quick tap never aims', () => {
    expect(aimAt(50)).toBeUndefined();
  });

  it('sweeps 0 → 1 → 0 and maps the zones to odd and even', () => {
    expect(gaugeAt(0)).toBe(0);
    expect(gaugeAt(550)).toBeCloseTo(1);
    expect(aimAt(400)).toBe('even');
    expect(aimAt(950)).toBe('odd');
    expect(aimAt(550)).toBeUndefined();
  });
});

describe('board grid', () => {
  it('puts every tile on the outer ring of a 9×9 grid, each in its own cell', () => {
    const cells = new Set<string>();
    for (let i = 0; i < TILE_COUNT; i++) {
      const { row, col } = gridCell(i);
      expect(row === 1 || row === 9 || col === 1 || col === 9).toBe(true);
      cells.add(`${row},${col}`);
    }
    expect(cells.size).toBe(TILE_COUNT);
  });

  it('places the corners and walks clockwise from START', () => {
    expect(gridCell(0)).toEqual({ row: 9, col: 9 });
    expect(gridCell(8)).toEqual({ row: 9, col: 1 });
    expect(gridCell(16)).toEqual({ row: 1, col: 1 });
    expect(gridCell(24)).toEqual({ row: 1, col: 9 });
    expect(gridCell(1)).toEqual({ row: 9, col: 8 });
    expect(gridCell(31)).toEqual({ row: 8, col: 9 });
  });
});

describe('3D board layout', async () => {
  const { BOARD_SIZE, TILE_RECTS, inward } = await import('../src/three/layout');

  it('keeps every tile inside the board and never overlapping another', () => {
    for (const a of TILE_RECTS) {
      expect(Math.abs(a.x) + a.w / 2).toBeLessThanOrEqual(BOARD_SIZE / 2 + 1e-9);
      expect(Math.abs(a.z) + a.d / 2).toBeLessThanOrEqual(BOARD_SIZE / 2 + 1e-9);
      for (const b of TILE_RECTS) {
        if (a === b) continue;
        const overlapX = Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 1e-9;
        const overlapZ = Math.abs(a.z - b.z) < (a.d + b.d) / 2 - 1e-9;
        expect(overlapX && overlapZ, `tiles ${a.index} and ${b.index}`).toBe(false);
      }
    }
  });

  it('points every tile inward, towards the board centre', () => {
    for (const rect of TILE_RECTS) {
      const dir = inward(rect);
      expect(dir.x * -rect.x + dir.z * -rect.z).toBeGreaterThan(0);
    }
  });
});
