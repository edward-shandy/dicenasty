import { describe, expect, it } from 'vitest';
import { IDLE_MS, IdleWatch, WARN_MS } from '../src/view/auto';

describe('idle watch', () => {
  it('warns with the seconds left, then hands over', () => {
    const w = new IdleWatch();
    w.touch(1_000);
    expect(w.check(1_000)).toBe('play');
    expect(w.check(1_000 + IDLE_MS - WARN_MS - 1)).toBe('play');
    expect(w.check(1_000 + IDLE_MS - WARN_MS)).toBe(WARN_MS / 1000);
    expect(w.check(1_000 + IDLE_MS - 1)).toBe(1);
    expect(w.check(1_000 + IDLE_MS)).toBe('auto');
  });

  it('starts over after any touch', () => {
    const w = new IdleWatch();
    w.touch(0);
    w.touch(IDLE_MS - 1);
    expect(w.check(IDLE_MS + 5)).toBe('play');
  });
});
