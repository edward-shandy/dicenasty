import { beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetName, nameIsKept, nameIsNew, nickname, onRename, setNickname, takeName } from '../src/nickname';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
});

describe('a nickname on two devices', () => {
  it('comes along when the player signs in on a device without one', () => {
    expect(takeName('kazmiii')).toBe(false);
    expect(nickname()).toBe('kazmiii');
  });

  it('goes to a profile that has none, as from before names were kept there', () => {
    store.set('dicenasty:name', 'kazmiii');
    expect(takeName(undefined)).toBe(true);
    expect(nickname()).toBe('kazmiii');
  });

  it('is the newer one until the server has it, and the server\'s after that', () => {
    const told = vi.fn();
    onRename(told);
    setNickname(' kazmiii ');
    setNickname('kazmiii');
    expect(told).toHaveBeenCalledTimes(1);
    expect(takeName('old')).toBe(true);
    expect(nickname()).toBe('kazmiii');
    nameIsKept();
    expect(takeName('newer')).toBe(false);
    expect(nickname()).toBe('newer');
    expect(takeName('')).toBe(false);
    expect(nickname()).toBe('');
  });

  it('is gone from a device that signs out', () => {
    setNickname('kazmiii');
    forgetName();
    expect([nickname(), nameIsNew(), takeName(undefined)]).toEqual(['', false, false]);
  });
});
