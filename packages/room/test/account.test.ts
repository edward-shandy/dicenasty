import { beforeEach, describe, expect, it } from 'vitest';
import { isFresh, newProfile, signIn } from '../src';
import type { Profile, SignInRequest } from '../src';

const code = (letter: string): string => letter.repeat(16);
const PHONE = code('A');
const TABLET = code('B');

describe('signing in with Google', () => {
  let links: Map<string, string>;
  let store: Map<string, { profile: Profile; owner: string | null }>;
  const has = (at: string, coins: number, owner: string | null = null) => store.set(at, { profile: { ...newProfile(), coins }, owner });
  const go = (account: string, req: SignInRequest = {}) =>
    signIn(
      {
        linked: async (a) => links.get(a) ?? null,
        link: async (a, c, instead) => {
          if ((links.get(a) ?? null) === instead) links.set(a, c);
          return links.get(a) ?? '';
        },
      },
      {
        look: async (c) => store.get(c) ?? null,
        create: async () => {
          const c = code('CDEFGH'[store.size]);
          has(c, 0);
          return c;
        },
        setOwner: async (c, owner) => void (store.get(c)!.owner = owner),
      },
      account,
      req,
    );
  beforeEach(() => {
    links = new Map();
    store = new Map();
  });

  it('keeps what this device already has', async () => {
    has(PHONE, 500);
    expect(await go('ana', { code: PHONE })).toMatchObject({ code: PHONE, as: 'saved', profile: { coins: 500 } });
    expect(store.get(PHONE)!.owner).toBe('ana');
  });

  it('brings it back on a new phone, with or without an empty profile there', async () => {
    has(PHONE, 500);
    await go('ana', { code: PHONE });
    has(TABLET, 0);
    for (const req of [{}, { code: TABLET }, { code: 'nonsense' }, { code: code('Z') }]) expect(await go('ana', req)).toMatchObject({ code: PHONE, as: 'back', profile: { coins: 500 } });
  });

  it('gives someone with nothing yet a new profile', async () => {
    const reply = await go('ana');
    expect(reply).toMatchObject({ as: 'saved', profile: { coins: 0 } });
    expect(links.size).toBe(1);
  });

  it('asks when both sides have something, and never adds them up', async () => {
    has(PHONE, 500);
    await go('ana', { code: PHONE });
    has(TABLET, 80);
    expect(await go('ana', { code: TABLET })).toMatchObject({ choose: { account: { coins: 500 }, device: { coins: 80 } } });
    expect(links.get('ana')).toBe(PHONE);
    expect(await go('ana', { code: TABLET, keep: 'account' })).toMatchObject({ code: PHONE, left: TABLET, profile: { coins: 500 } });
    expect(await go('ana', { code: TABLET, keep: 'device' })).toMatchObject({ code: TABLET, left: PHONE, profile: { coins: 80 } });
    expect(links.get('ana')).toBe(TABLET);
    expect([store.get(PHONE)!.owner, store.get(TABLET)!.owner]).toEqual([null, 'ana']);
  });

  it("leaves someone else's profile on a shared phone alone", async () => {
    has(PHONE, 500);
    await go('ana', { code: PHONE });
    const ben = await go('ben', { code: PHONE });
    expect(ben).toMatchObject({ profile: { coins: 0 } });
    expect(await go('ben', { code: PHONE, keep: 'device' })).toMatchObject({ profile: { coins: 0 } });
    expect(store.get(PHONE)!.owner).toBe('ana');
    expect(links.get('ana')).toBe(PHONE);
  });

  it('ends on one profile when two devices sign in at the same moment', async () => {
    has(PHONE, 500);
    has(TABLET, 80);
    const [a, b] = await Promise.all([go('ana', { code: PHONE }), go('ana', { code: TABLET })]);
    expect(a).toMatchObject({ code: PHONE });
    expect(b).toHaveProperty('choose');
  });

  it('knows an untouched profile', () => {
    expect(isFresh(newProfile())).toBe(true);
    expect(isFresh({ ...newProfile(), cards: { 'corgi-rare': 1 } })).toBe(false);
    expect(isFresh({ ...newProfile(), dice: ['ivory', 'jade'] })).toBe(false);
  });
});
