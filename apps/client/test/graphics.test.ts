import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let store: Map<string, string>;
/** A new visit: the setting reads what the last one left behind. */
const visit = async () => {
  vi.resetModules();
  return (await import('../src/three/graphics')).graphics;
};

describe('graphics', () => {
  beforeEach(() => {
    store = new Map();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
    vi.stubGlobal('navigator', { deviceMemory: 8 });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('starts on auto, at high', async () => {
    const g = await visit();
    expect([g.choice, g.grade]).toEqual(['auto', 'high']);
  });

  it('steps down one grade at a time, or straight to low, and remembers it', async () => {
    let g = await visit();
    expect(g.stepDown(false)).toBe(true);
    expect(g.grade).toBe('medium');
    g = await visit();
    expect([g.choice, g.grade]).toEqual(['auto', 'medium']);
    g.stepDown(false);
    expect(g.grade).toBe('low');
    expect(g.stepDown(true)).toBe(false);
  });

  it('gives the device another chance after two weeks, or when auto is picked again', async () => {
    vi.useFakeTimers();
    let g = await visit();
    g.stepDown(true);
    vi.advanceTimersByTime(15 * 24 * 3_600_000);
    g = await visit();
    expect(g.grade).toBe('high');
    g.stepDown(true);
    g.choose('auto');
    expect(g.grade).toBe('high');
  });

  it("never overrules the player's own pick", async () => {
    let g = await visit();
    g.choose('high');
    expect(g.stepDown(true)).toBe(false);
    g = await visit();
    expect([g.choice, g.grade]).toEqual(['high', 'high']);
  });

  it('starts lower on a phone with little memory', async () => {
    vi.stubGlobal('navigator', { deviceMemory: 2 });
    expect((await visit()).grade).toBe('medium');
  });

  it('works without storage', async () => {
    vi.stubGlobal('localStorage', undefined);
    const g = await visit();
    g.choose('low');
    expect(g.grade).toBe('low');
  });
});
