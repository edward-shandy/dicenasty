import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { THEMES, moodAt, themeFor } from '../src/three/theme';

describe('match theme', () => {
  it('gives every player of a match the same world', () => {
    for (const seed of [0, 1, 7, 123, 2 ** 31 - 1]) expect(themeFor(seed)).toBe(themeFor(seed));
  });

  it('accepts any number as a seed, as ?seed= does', () => {
    for (const seed of [-3, 2.7, 1e12]) expect(THEMES).toContain(themeFor(seed));
  });

  it('brings up all five worlds about equally often', () => {
    const count = new Map<string, number>();
    for (let i = 0; i < 5_000; i++) {
      const theme = themeFor(Math.floor(((i * 0.6180339887) % 1) * 2 ** 31));
      count.set(theme, (count.get(theme) ?? 0) + 1);
    }
    expect([...count.keys()].sort()).toEqual([...THEMES].sort());
    for (const n of count.values()) expect(n).toBeGreaterThan(800);
  });

  it("follows the player's own clock before a match", () => {
    expect([0, 4, 5, 6, 7, 12, 16, 17, 18, 19, 23].map(moodAt).join(' ')).toBe('night night sunset sunset day day day sunset sunset night night');
  });

  it('has a model and a height map for every island', () => {
    for (const theme of THEMES)
      for (const part of ['', '_a', '_b'])
        for (const ext of ['glb', 'json']) expect(existsSync(new URL(`../public/models/world/${theme}${part}.${ext}`, import.meta.url)), `${theme}${part}.${ext}`).toBe(true);
  });
});
