import { existsSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BOARD, isProperty } from '@dicenasty/engine';
import { LANDMARKS } from '../src/view/landmarks';

describe('landmark pictures', () => {
  it('has a render for every country and Wonder, small enough for a phone', () => {
    const ids = BOARD.filter(isProperty).map((t) => t.id);
    expect(Object.keys(LANDMARKS).sort()).toEqual([...ids].sort());
    for (const id of ids)
      for (const [dir, limit] of [['', 160], ['small/', 40]] as const) {
        const file = new URL(`../src/assets/landmarks/${dir}${id}.webp`, import.meta.url);
        expect(existsSync(file), `${dir}${id}`).toBe(true);
        expect(statSync(file).size / 1024, `${dir}${id}`).toBeLessThan(limit);
      }
  });
});
