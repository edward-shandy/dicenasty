import { describe, expect, it } from 'vitest';
import {
  CARD_LEVELS,
  CORNER,
  DICE,
  ECONOMY,
  GRADES,
  LUCK,
  LUCK_OF,
  SKILLS,
  WORLD,
  botAction,
  createGame,
  investedValue,
  levelCost,
  luckChance,
  nextRandom,
  playOut,
  propertyTile,
  rentFor,
  round10,
  takeoverCost,
} from '../src/index.js';
import type { Gear, GameEvent, GameState, LuckId, TokenId } from '../src/index.js';
import { act, own, placeAt, player } from './helpers.js';

const INDIA = 4;
const PYRAMIDS = 5;
const TOKENS: TokenId[] = ['corgi', 'cat', 'penguin', 'turtle'];

/** Two players with gear; the tokens' own skills are Homecoming and Icebreaker unless a hero replaces them. */
function geared(p1: Gear = {}, p2: Gear = {}, tokens: [TokenId, TokenId] = ['corgi', 'penguin'], skills = true): GameState {
  return createGame({
    seed: 7,
    players: [
      { id: 'p1', name: 'One', token: tokens[0], gear: p1 },
      { id: 'p2', name: 'Two', token: tokens[1], gear: p2 },
    ],
    config: { skills, events: false },
  });
}

/** The RNG state after which the dice come up `a` and `b` and the next draws satisfy `then`. */
function rigged(s: GameState, a: number, b: number, ...then: ((x: number) => boolean)[]): GameState {
  for (let rng = 1; rng < 5_000_000; rng++) {
    let state = rng;
    const draw = () => {
      const [value, next] = nextRandom(state);
      state = next;
      return value;
    };
    if (1 + Math.floor(draw() * 6) !== a || 1 + Math.floor(draw() * 6) !== b) continue;
    if (then.every((ok) => ok(draw()))) return { ...s, rng };
  }
  throw new Error('No such roll');
}
const hit = (x: number) => x < 0.01;
const miss = (x: number) => x > 0.99;
const lucks = (s: GameState): LuckId[] => s.events.filter((e): e is Extract<GameEvent, { type: 'LUCK' }> => e.type === 'LUCK').map((e) => e.luck);

describe('hero skills', () => {
  it("replace the token's own skill", () => {
    const s = act(rigged(placeAt(geared({ hero: 'hana' }), 'p1', 30), 1, 4), { type: 'ROLL' });
    expect(s.events.some((e) => e.type === 'SKILL')).toBe(false);
    const plain = act(rigged(placeAt(geared(), 'p1', 30), 1, 4), { type: 'ROLL' });
    expect(plain.events.some((e) => e.type === 'SKILL')).toBe(true);
  });

  it('Swift Blade takes over for less', () => {
    const s = own(geared({ hero: 'hana' }), 'p2', [INDIA]);
    const next = act(rigged(s, 1, 3), { type: 'ROLL' });
    const full = takeoverCost(next, INDIA);
    expect(next.pending).toMatchObject({ type: 'TAKEOVER', cost: round10(investedValue(next, INDIA) * ECONOMY.takeoverMultiplier * SKILLS.swiftBladeTakeover) });
    expect(takeoverCost(next, INDIA, player(next, 'p1'))).toBeLessThan(full);
  });

  it('Sea Trade buys Wonders for less, and nothing else', () => {
    const wonder = act(rigged(geared({ hero: 'kai' }), 1, 4), { type: 'ROLL' });
    const price = round10(propertyTile(PYRAMIDS).price * SKILLS.seaTradeWonder);
    expect(wonder.pending).toMatchObject({ type: 'BUY', options: [{ level: 0, cost: price }] });
    const cash = player(wonder, 'p1').cash;
    expect(player(act(wonder, { type: 'BUY', level: 0 }), 'p1').cash).toBe(cash - price);
    const country = act(rigged(geared({ hero: 'kai' }), 1, 3), { type: 'ROLL' });
    expect(country.pending).toMatchObject({ options: [{ level: 0, cost: propertyTile(INDIA).price }, expect.anything()] });
  });

  it('Grand Stage builds for less but pays full price for land', () => {
    const s = act(rigged(geared({ hero: 'sari' }), 1, 3), { type: 'ROLL' });
    const tile = propertyTile(INDIA);
    expect(s.pending).toMatchObject({ options: [{ level: 0, cost: tile.price }, { level: 1, cost: levelCost(tile, 1, SKILLS.grandStageBuild) }] });
  });

  it('Dragon Toll collects more rent', () => {
    const plain = rentFor(own(geared(), 'p2', [INDIA], 3), INDIA);
    expect(rentFor(own(geared({}, { hero: 'raka' }), 'p2', [INDIA], 3), INDIA)).toBe(round10(plain * SKILLS.dragonTollRent));
  });
});

describe('card luck', () => {
  it('grows with the grade and is full for Legend and Mythic', () => {
    expect((['rare', 'epic', 'legend', 'mythic'] as const).map((g) => luckChance('raka', g))).toEqual([0.04, 0.08, 0.12, 0.12]);
    for (const c of Object.keys(LUCK_OF) as (keyof typeof LUCK_OF)[]) expect(luckChance(c, 'legend')).toBe(LUCK_OF[c].chance);
  });

  it('grows with every level, but never past the next grade', () => {
    for (const c of Object.keys(LUCK_OF) as (keyof typeof LUCK_OF)[]) {
      for (const g of GRADES) {
        for (let level = 2; level <= CARD_LEVELS; level++) expect(luckChance(c, g, level)).toBeGreaterThan(luckChance(c, g, level - 1));
      }
      expect(luckChance(c, 'rare', CARD_LEVELS)).toBeLessThan(luckChance(c, 'epic'));
      expect(luckChance(c, 'epic', CARD_LEVELS)).toBeLessThan(luckChance(c, 'legend'));
    }
    expect([1, 2, 10, 99].map((level) => luckChance('hana', 'mythic', level))).toEqual([0.15, 0.156, 0.2, 0.2]);
  });

  it('is rolled at the level of the card', () => {
    const between = (x: number) => x > 0.16 && x < 0.2;
    const s = own(geared({ hero: 'hana', grade: 'mythic' }, {}), 'p2', [INDIA], 2);
    expect(lucks(act(rigged(s, 1, 3, between), { type: 'ROLL' }))).toEqual([]);
    const high = own(geared({ hero: 'hana', grade: 'mythic', level: CARD_LEVELS }, {}), 'p2', [INDIA], 2);
    expect(lucks(act(rigged(high, 1, 3, between), { type: 'ROLL' }))).toEqual(['PETAL_GUARD']);
  });

  it('needs a card: without a grade there is no luck and no extra dice are drawn', () => {
    const s = act(rigged(own(geared({}, { hero: 'raka' }), 'p2', [INDIA]), 1, 3, hit), { type: 'ROLL' });
    expect(lucks(s)).toEqual([]);
  });

  it('Eruption and Petal Guard change the rent', () => {
    const s = own(geared({ hero: 'hana', grade: 'mythic' }, { hero: 'raka', grade: 'mythic' }), 'p2', [INDIA], 2);
    const rent = rentFor(s, INDIA);
    const cash = player(s, 'p1').cash;
    const erupted = act(rigged(s, 1, 3, hit, miss), { type: 'ROLL' });
    expect(lucks(erupted)).toEqual(['ERUPTION']);
    expect(player(erupted, 'p1').cash).toBe(cash - round10(rent * LUCK.eruptionRent));
    const guarded = act(rigged(s, 1, 3, miss, hit), { type: 'ROLL' });
    expect(lucks(guarded)).toEqual(['PETAL_GUARD']);
    expect(player(guarded, 'p1').cash).toBe(cash - round10(rent * LUCK.petalRent));
  });

  it('Slip Away pays nothing and keeps the insurance', () => {
    const s = own(geared({ grade: 'legend' }, {}, ['penguin', 'corgi']), 'p2', [INDIA], 2);
    player(s, 'p1').insurance = 1;
    const cash = player(s, 'p1').cash;
    const next = act(rigged(s, 1, 3, hit), { type: 'ROLL' });
    expect(lucks(next)).toEqual(['SLIP_AWAY']);
    expect(player(next, 'p1')).toMatchObject({ cash, insurance: 1 });
  });

  it('Magma Armor stops a takeover before any money moves', () => {
    const s = own(geared({}, { grade: 'legend' }, ['corgi', 'turtle']), 'p2', [INDIA]);
    const asked = act(rigged(s, 1, 3), { type: 'ROLL' });
    const cash = asked.players.map((p) => p.cash);
    // Any draw below the chance will do here, so the seed is searched for one directly.
    let next = asked;
    for (let rng = 1; !lucks(next).length; rng++) next = act({ ...asked, rng }, { type: 'TAKEOVER' });
    expect(next.properties[INDIA].owner).toBe('p2');
    expect(next.players.map((p) => p.cash)).toEqual(cash);
  });

  it('Encore makes an upgrade free', () => {
    const s = own(geared({ hero: 'sari', grade: 'mythic' }), 'p1', [INDIA]);
    const asked = act(rigged(s, 1, 3), { type: 'ROLL' });
    const cash = player(asked, 'p1').cash;
    let next = act({ ...asked, rng: 1 }, { type: 'BUILD', level: 1 });
    for (let rng = 2; !lucks(next).length; rng++) next = act({ ...asked, rng }, { type: 'BUILD', level: 1 });
    expect(player(next, 'p1').cash).toBe(cash);
    expect(next.properties[INDIA].level).toBe(1);
    expect(next.events).toContainEqual(expect.objectContaining({ type: 'BUILT', cost: 0 }));
  });

  it('Royal Payday doubles the salary, Gold Rush included', () => {
    const s = placeAt(geared({ grade: 'legend' }), 'p1', 30);
    s.world.active = { id: 'GOLD_RUSH', until: 99 };
    const cash = player(s, 'p1').cash;
    const next = act(rigged(s, 2, 4, hit), { type: 'ROLL' });
    expect(lucks(next)).toEqual(['ROYAL_PAYDAY']);
    expect(player(next, 'p1').cash).toBe(cash + ECONOMY.salary * WORLD.goldRushSalary * 2 + SKILLS.homecomingBonus);
  });

  it('Lucky Paw adds to a Fortune Card and Treasure Tide to a roll', () => {
    const cat = geared({ grade: 'legend' }, {}, ['cat', 'corgi']);
    cat.fortune = { deck: ['SHIELD'], next: 0 };
    const paw = act(rigged(cat, 1, 2, hit), { type: 'ROLL' });
    expect(lucks(paw)).toEqual(['LUCKY_PAW']);
    expect(player(paw, 'p1').cash - player(cat, 'p1').cash).toBe(LUCK.pawBonus);
    const kai = geared({ hero: 'kai', grade: 'mythic' });
    const tide = act(rigged(kai, 1, 3, hit), { type: 'ROLL' });
    expect(lucks(tide)).toEqual(['TREASURE_TIDE']);
    expect(player(tide, 'p1').cash - player(kai, 'p1').cash).toBe(LUCK.tideBonus);
  });
});

describe('dice', () => {
  it('Lava and Dynasty Star pay for doubles', () => {
    for (const die of ['lava', 'sakura', 'genesis', 'star'] as const) {
      const s = geared({ die });
      const next = act(rigged(s, 2, 2), { type: 'ROLL' });
      expect(next.events).toContainEqual({ type: 'DIE_BONUS', playerId: 'p1', die, amount: DICE[die].doubleCash });
      expect(player(next, 'p1').cash - player(s, 'p1').cash).toBe(DICE[die].doubleCash);
    }
  });

  it("the die's luck turns a roll into a double", () => {
    const next = act(rigged(geared({ die: 'star' }), 1, 4, hit), { type: 'ROLL' });
    const rolled = next.events.find((e) => e.type === 'ROLLED');
    expect(rolled).toMatchObject({ roll: { doubles: true } });
    if (rolled?.type === 'ROLLED') expect(rolled.roll.total).toBe(rolled.roll.dice[0] * 2);
    expect(lucks(next)).toEqual(['DIE']);
    expect(next.events).toContainEqual(expect.objectContaining({ type: 'DIE_BONUS' }));
  });

  it('three doubles strand everyone but the owner of the Dynasty Star, whose streak still ends', () => {
    const third = (gear: Gear) => {
      const s = geared(gear);
      s.turn.doubles = 2;
      return act(rigged(s, 2, 2), { type: 'ROLL' });
    };
    expect(player(third({ die: 'lava' }), 'p1').position).toBe(CORNER.ISLAND);
    const star = third({ die: 'star' });
    expect(player(star, 'p1').position).toBe(4);
    expect(star.turn.extraRoll).toBe(false);
    expect(star.pending).toMatchObject({ type: 'BUY', playerId: 'p1' });
    expect(act(star, { type: 'PASS' }).pending).toMatchObject({ playerId: 'p2' });
  });

  it('Ice halves the bail', () => {
    const s = geared({}, { die: 'ice' }, ['corgi', 'cat']);
    player(s, 'p2').strandedTurns = 3;
    expect(act(act(rigged(s, 1, 4), { type: 'ROLL' }), { type: 'PASS' }).pending).toMatchObject({ type: 'STRANDED', bail: ECONOMY.bail / 2 });
  });
});

describe('Classic', () => {
  it('ignores cards and dice', () => {
    const s = own(geared({ hero: 'hana', grade: 'mythic', die: 'star' }, { hero: 'raka', grade: 'mythic' }, ['corgi', 'penguin'], false), 'p2', [INDIA], 2);
    const plain = own(geared({}, {}, ['corgi', 'penguin'], false), 'p2', [INDIA], 2);
    expect(rentFor(s, INDIA)).toBe(rentFor(plain, INDIA));
    const [a, b] = [s, plain].map((g) => act(rigged(g, 2, 2, hit, hit), { type: 'ROLL' }));
    expect(a.events).toEqual(b.events);
    expect(a.players.map((p) => p.cash)).toEqual(b.players.map((p) => p.cash));
  });
});

describe("the game master's die", () => {
  it('is at least as strong as every other die in everything', () => {
    const { star, ...rest } = DICE;
    for (const die of Object.values(rest)) {
      expect(star.luck).toBeGreaterThan(die.luck);
      expect(star.aim ?? 0).toBeGreaterThanOrEqual(die.aim ?? 0);
      expect(star.bail ?? 1).toBeLessThanOrEqual(die.bail ?? 1);
      expect(star.doubleCash ?? 0).toBeGreaterThan(die.doubleCash ?? 0);
    }
    expect(star.keepsRolling).toBe(true);
  });
});

describe('whole games with every card and die', () => {
  it('finish, never lose money from nowhere, and replay the same way', () => {
    const heroes = ['hana', 'kai', 'sari', 'raka'] as const;
    const dice = ['jade', 'ice', 'lava', 'sakura', 'genesis', 'star'] as const;
    const seen = new Set<string>();
    for (let seed = 1; seed <= 120; seed++) {
      const make = () =>
        createGame({
          seed,
          players: TOKENS.map((token, i) => ({ id: `p${i}`, name: token, token, gear: { die: dice[(seed + i) % 6], grade: seed % 2 ? 'mythic' : 'legend', ...(seed % 2 && { hero: heroes[(seed + i) % 4] }) } })),
          config: { teams: seed % 3 === 0 },
        });
      const end = playOut(make(), {
        policy: (s) => botAction(s, 'normal'),
        onStep: (s) => {
          for (const p of s.players) expect(p.cash).toBeGreaterThanOrEqual(0);
          for (const e of s.events) if (e.type === 'LUCK') seen.add(e.luck);
        },
      });
      expect(end.winner).not.toBeNull();
      if (seed <= 5) expect(playOut(make(), { policy: (s) => botAction(s, 'normal') })).toEqual(end);
    }
    expect([...seen].sort()).toEqual(['DIE', ...Object.values(LUCK_OF).map((l) => l.luck)].sort());
  });
});
