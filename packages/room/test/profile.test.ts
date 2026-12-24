import { CARD_LEVELS, HERO_IDS } from '@dicenasty/engine';
import { describe, expect, it } from 'vitest';
import {
  CARDS,
  DIE_PRICE,
  EARN,
  EXP,
  LEVEL_PRICE,
  PACK,
  PROFILE_CODE,
  ProfileRuleError,
  SHARDS,
  cardInUse,
  cardLevel,
  craft,
  GIFT_MAX,
  gearFor,
  leadingToken,
  levelOf,
  levelPrice,
  levelUp,
  loadoutFor,
  giveCoins,
  giveGmDie,
  newProfile,
  newProfileCode,
  openPack,
  owns,
  readProfileCode,
  rewardOnline,
  rewardSolo,
  runProfile,
  showProfileCode,
  splitCard,
  upgradeProfile,
  wantedToken,
} from '../src';
import type { CardId, Profile } from '../src';

const DAY = 86_400_000;
const NOON = Date.UTC(2026, 11, 23, 12);
const rich = (coins = 1e9): Profile => ({ ...newProfile(), coins });
const why = (run: () => unknown): string => {
  try {
    run();
  } catch (err) {
    if (err instanceof ProfileRuleError) return err.code;
    throw err;
  }
  return 'fine';
};

/** A small fixed-seed generator, so the odds are checked on the same draws every time. */
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

describe('packs', () => {
  it('cost coins and refuse an empty purse', () => {
    const p = rich(PACK.price);
    openPack(p, () => 0.5);
    expect(p.coins).toBe(0);
    expect(why(() => openPack(p, () => 0.5))).toBe('poor');
    expect(p.packs).toBe(1);
  });

  it('come up with the odds shown to players', () => {
    expect(Object.values(PACK.odds).reduce((a, b) => a + b)).toBeCloseTo(1);
    const n = 200_000;
    const random = rng(1);
    const seen = { rare: 0, epic: 0, legend: 0, mythic: 0 };
    // Without the guarantee, which would add Mythics.
    for (let i = 0; i < n; i++) seen[splitCard(openPack({ ...rich(), dry: 0 }, random).card).grade] += 1;
    for (const [grade, odds] of Object.entries(PACK.odds)) expect(seen[grade as keyof typeof seen] / n).toBeCloseTo(odds, 2);
  });

  it('bring a Mythic within 80, and start counting again after one', () => {
    const p = rich();
    for (let i = 1; i < PACK.mythicWithin; i++) expect(splitCard(openPack(p, () => 0.99).card).grade).toBe('rare');
    expect(splitCard(openPack(p, () => 0.99).card).grade).toBe('mythic');
    expect(p.dry).toBe(0);
    expect(splitCard(openPack(p, () => 0.99).card).grade).toBe('rare');
  });

  it('turn a card you have into shards, which buy the one you want', () => {
    const p = rich();
    expect(openPack(p, () => 0.99)).toEqual({ card: 'turtle-rare', shards: 0 });
    expect(openPack(p, () => 0.99)).toEqual({ card: 'turtle-rare', shards: SHARDS.duplicate.rare });
    expect(why(() => craft(p, 'corgi-rare'))).toBe('poor');
    p.shards = SHARDS.craft.rare;
    craft(p, 'corgi-rare');
    expect(owns(p, 'corgi-rare')).toBe(true);
    expect(p.shards).toBe(0);
    expect(why(() => craft(p, 'corgi-rare'))).toBe('owned');
  });

  it('grow level by level for coins, and carry the level into a match', () => {
    const p = { ...newProfile(), cards: { 'corgi-rare': 1, 'hana-mythic': 1 } } as Profile;
    expect(gearFor(p, 'corgi')).toEqual({ grade: 'rare' });
    expect(levelPrice(p, 'corgi-rare')).toBe(LEVEL_PRICE.rare);
    expect(why(() => levelUp(p, 'corgi-rare'))).toBe('poor');
    expect(why(() => levelUp(p, 'cat-rare'))).toBe('locked');
    expect(why(() => levelUp(p, 'hana-rare'))).toBe('unknown');
    p.coins = 1_000;
    runProfile(p, 'level', { card: 'corgi-rare' }, Math.random, 0);
    expect(p.coins).toBe(1_000 - LEVEL_PRICE.rare);
    expect(cardLevel(p, 'corgi-rare')).toBe(2);
    expect(levelPrice(p, 'corgi-rare')).toBe(LEVEL_PRICE.rare * 2);
    expect(gearFor(p, 'corgi')).toEqual({ grade: 'rare', level: 2 });
    expect(gearFor(p, 'cat')).toEqual({});
    p.loadout.hero = 'hana';
    expect(gearFor(p, 'corgi')).toEqual({ hero: 'hana', grade: 'mythic' });
    p.coins = 100_000;
    while (levelPrice(p, 'hana-mythic') !== null) levelUp(p, 'hana-mythic');
    expect(gearFor(p, 'cat')).toEqual({ hero: 'hana', grade: 'mythic', level: CARD_LEVELS });
    const { coins } = p;
    expect(why(() => levelUp(p, 'hana-mythic'))).toBe('top');
    expect(p.coins).toBe(coins);
  });

  it('hold every hero, each as likely as the next', () => {
    expect(CARDS).toHaveLength(16);
    const random = rng(2);
    const seen: Partial<Record<CardId, number>> = {};
    for (let i = 0; i < 4_000; i++) {
      const { card } = openPack({ ...rich(), cards: {}, dry: PACK.mythicWithin - 1 }, random);
      seen[card] = (seen[card] ?? 0) + 1;
    }
    expect(Object.keys(seen).sort()).toEqual(HERO_IDS.map((h) => `${h}-mythic`).sort());
    for (const n of Object.values(seen)) expect(n / 4_000).toBeCloseTo(0.25, 1);
  });
});

describe('dice and what a player has on', () => {
  it('are bought once and only worn when owned', () => {
    const p = rich(DIE_PRICE.genesis);
    const run = (op: 'die' | 'equip', req: object) => runProfile(p, op, req, () => 0, NOON);
    expect(why(() => run('equip', { loadout: { die: 'genesis' } }))).toBe('locked');
    run('die', { die: 'genesis' });
    expect(p.coins).toBe(0);
    expect(why(() => run('die', { die: 'genesis' }))).toBe('owned');
    expect(why(() => run('die', { die: 'jade' }))).toBe('poor');
    expect(why(() => run('die', { die: 'gold' }))).toBe('unknown');
    expect(why(() => run('equip', { loadout: { hero: 'hana' } }))).toBe('locked');
    run('equip', { loadout: { die: 'genesis' } });
    expect(gearFor(p, 'corgi')).toEqual({ die: 'genesis' });
  });

  it('plays with the companion card a player picks, which puts their hero away', () => {
    const p = { ...rich(0), cards: { 'corgi-legend': 1, 'penguin-rare': 1, 'penguin-epic': 1, 'hana-mythic': 1 }, levels: { 'penguin-rare': 3 } } as Profile;
    const run = (loadout: ReturnType<typeof loadoutFor>) => runProfile(p, 'equip', { loadout }, () => 0, 0);
    expect([wantedToken(p), cardInUse(p)]).toEqual(['corgi', 'corgi-legend']);
    run(loadoutFor('hana-mythic'));
    expect([wantedToken(p), cardInUse(p)]).toEqual([undefined, 'hana-mythic']);
    run(loadoutFor('penguin-rare'));
    expect(p.loadout.hero).toBeNull();
    expect([wantedToken(p), leadingToken(p), cardInUse(p)]).toEqual(['penguin', 'penguin', 'penguin-rare']);
    expect(gearFor(p, 'penguin')).toEqual({ grade: 'rare', level: 3 });
    expect(gearFor(p, 'corgi')).toEqual({ grade: 'legend' });
    // The pick is still there once the hero is put away again.
    run({ hero: 'hana' });
    run({ hero: null });
    expect(cardInUse(p)).toBe('penguin-rare');
    expect(why(() => run({ card: 'cat-epic' }))).toBe('locked');
    expect(why(() => run({ card: 'hana-mythic' }))).toBe('locked');
    expect([wantedToken(newProfile()), cardInUse(newProfile())]).toEqual([undefined, undefined]);
  });

  it("use the best card of the seat's explorer, or the hero anywhere", () => {
    const p = rich();
    p.cards = { 'cat-rare': 1, 'cat-epic': 2, 'hana-mythic': 1 };
    expect(gearFor(p, 'cat')).toEqual({ grade: 'epic' });
    expect(gearFor(p, 'corgi')).toEqual({});
    p.loadout.hero = 'hana';
    expect(gearFor(p, 'corgi')).toEqual({ hero: 'hana', grade: 'mythic' });
  });
});

describe('coins', () => {
  it('pay online matches up to a daily limit, with a bonus for the first win of the day', () => {
    const p = newProfile();
    expect(rewardOnline(p, false, NOON).total).toBe(EARN.onlineFinish);
    expect(rewardOnline(p, true, NOON).total).toBe(EARN.onlineWin + EARN.firstWin);
    expect(rewardOnline(p, true, NOON).total).toBe(EARN.onlineWin);
    for (let i = 3; i < EARN.onlineADay; i++) rewardOnline(p, false, NOON);
    expect(rewardOnline(p, true, NOON)).toMatchObject({ total: 0, limit: 'online' });
    expect(rewardOnline(p, true, NOON + DAY).total).toBe(EARN.onlineWin + EARN.firstWin);
  });

  it('pay five matches against bots a day, and none that ended too soon to be real', () => {
    const p = newProfile();
    let now = NOON;
    for (let i = 0; i < EARN.soloADay; i++) {
      expect(rewardSolo(p, false, now).total).toBe(EARN.solo);
      expect(why(() => rewardSolo(p, false, now + 1_000))).toBe('too-soon');
      now += EARN.soloGapMs;
    }
    expect(rewardSolo(p, true, now)).toMatchObject({ total: 0, limit: 'solo' });
    // Five matches make level 2, and the sixth brings no experience either.
    expect(p.exp).toBe(EXP.soloFinish * EARN.soloADay);
    expect(p.coins).toBe(EARN.solo * EARN.soloADay + EXP.levelCoins);
  });
});

describe('experience', () => {
  it('makes every level a little longer than the one before', () => {
    expect(levelOf()).toEqual({ level: 1, into: 0, need: 100 });
    expect(levelOf(99)).toEqual({ level: 1, into: 99, need: 100 });
    expect(levelOf(100)).toEqual({ level: 2, into: 0, need: 125 });
    expect(levelOf(1_800).level).toBe(10);
    expect(levelOf(13_049).level).toBe(29);
    expect(levelOf(13_050).level).toBe(30);
  });

  it('comes from online matches even after the coins of the day, with coins for each new level', () => {
    const p = { ...newProfile(), day: '2026-12-23', today: { online: EARN.onlineADay, solo: 0, won: true } };
    expect(rewardOnline(p, false, NOON)).toMatchObject({ total: 0, coins: 0, limit: 'online', exp: { gained: EXP.onlineFinish, coins: 0, packs: 0 } });
    expect(rewardOnline(p, true, NOON)).toMatchObject({ total: 0, coins: EXP.levelCoins, exp: { gained: EXP.onlineWin, now: 150, coins: EXP.levelCoins, packs: 0 } });
  });

  it('brings a free pack with level 5, which opens before any coins are spent', () => {
    // Level 5 starts at 100 + 125 + 150 + 175.
    const p = { ...newProfile(), exp: 549 };
    expect(rewardSolo(p, true, NOON).exp).toMatchObject({ packs: 1, coins: EXP.levelCoins });
    p.coins = PACK.price;
    openPack(p, () => 0.99);
    expect(p).toMatchObject({ coins: PACK.price, freePacks: 0, packs: 1 });
    openPack(p, () => 0.99);
    expect(p.coins).toBe(0);
    expect(why(() => openPack(p, () => 0.99))).toBe('poor');
  });
});

describe('recovery codes', () => {
  it('read back however people type them', () => {
    const code = newProfileCode((n) => Math.floor(Math.random() * n));
    expect(code).toMatch(PROFILE_CODE);
    expect(readProfileCode(` ${showProfileCode(code).toLowerCase()} `)).toBe(code);
    for (const bad of ['', 'ABCD', undefined, 7, `${code}A`]) expect(readProfileCode(bad)).toBeNull();
  });
});

describe('coins from the game master', () => {
  it('adds a whole, sensible amount', () => {
    const p = rich(50);
    giveCoins(p, 25_000);
    expect(p.coins).toBe(25_050);
  });

  it('refuses anything else and changes nothing', () => {
    const p = rich(50);
    for (const bad of [0, -5, 1.5, NaN, Infinity, GIFT_MAX + 1, '100', null, undefined]) expect(why(() => giveCoins(p, bad))).toBe('unknown');
    expect(p.coins).toBe(50);
  });
});

describe("the game master's die", () => {
  it('is not for sale, whatever a player has', () => {
    const p = rich(GIFT_MAX);
    expect(why(() => runProfile(p, 'die', { die: 'star' }, () => 0, 0))).toBe('unknown');
    expect(why(() => runProfile(p, 'equip', { loadout: { die: 'star' } }, () => 0, 0))).toBe('locked');
    expect(p.coins).toBe(GIFT_MAX);
    expect(p.dice).toEqual(['ivory']);
    expect(DIE_PRICE).not.toHaveProperty('star');
  });

  it('comes ready to throw, once', () => {
    const p = rich(0);
    giveGmDie(p);
    giveGmDie(p);
    expect(p.dice).toEqual(['ivory', 'star']);
    expect(gearFor(p, 'corgi')).toEqual({ die: 'star' });
  });

  it('turns into Genesis for whoever bought it when it was on sale, and only then', () => {
    const old = { ...rich(5), v: 1, dice: ['ivory', 'jade', 'star'], loadout: { hero: null, die: 'star' } } as Parameters<typeof upgradeProfile>[0];
    const now = upgradeProfile(old);
    expect(now).toMatchObject({ v: 2, coins: 5, dice: ['ivory', 'jade', 'genesis'], loadout: { die: 'genesis' } });
    giveGmDie(now);
    expect(upgradeProfile(now).dice).toContain('star');
  });
});

describe('who stands in the hub', () => {
  const having = (...cards: string[]) => ({ ...newProfile(), cards: Object.fromEntries(cards.map((c) => [c, 1])) });

  it('is Corgi until there is a card', () => {
    expect(leadingToken(null)).toBe('corgi');
    expect(leadingToken(newProfile())).toBe('corgi');
  });

  it('is the explorer with the best card', () => {
    expect(leadingToken(having('turtle-rare'))).toBe('turtle');
    expect(leadingToken(having('corgi-rare', 'cat-epic', 'penguin-legend'))).toBe('penguin');
  });
});

describe('the nickname', () => {
  it('is kept with the profile, tidied up, and can be cleared', () => {
    const p = newProfile();
    expect(p.name).toBeUndefined();
    runProfile(p, 'name', { name: '  Kaz   miii the very long ' }, () => 0, 0);
    expect(p.name).toBe('Kaz miii the');
    runProfile(p, 'name', { name: 7 as unknown as string }, () => 0, 0);
    expect(p.name).toBe('');
  });
});
