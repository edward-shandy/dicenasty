import { describe, expect, it } from 'vitest';
import {
  CORNER,
  ECONOMY,
  FORTUNE_AMOUNTS,
  SKILLS,
  WORLD,
  buyOptions,
  createGame,
  investedValue,
  levelCost,
  propertyTile,
  rentFor,
  step,
  takeoverCost,
} from '../src/index.js';
import type { FortuneCardId, GameState, TokenId, WorldEventId } from '../src/index.js';
import { act, eventTypes, game, own, placeAt, player, roll } from './helpers.js';

const VIETNAM = 1;
const PHILIPPINES = 2;
const INDIA = 4;
const PYRAMIDS = 5;
const TURKEY = 6;
const MEXICO = 7;

/** p1 lands on the first Fortune tile (START + 3) and draws `card`. */
function draw(card: FortuneCardId, setup: (s: GameState) => GameState = (s) => s, players = 2): GameState {
  const s = setup(game(players));
  s.fortune = { deck: [card], next: 0 };
  return roll(s, 1, 2);
}

function withEvent(s: GameState, id: WorldEventId, extra: Partial<NonNullable<GameState['world']['active']>> = {}): GameState {
  s.world.active = { id, until: 99, ...extra };
  return s;
}

/** A classic game where seat 1 plays `token`, with skills on. */
function skilled(token: TokenId): GameState {
  const others = (['corgi', 'cat', 'penguin', 'turtle'] as TokenId[]).filter((t) => t !== token);
  return createGame({
    seed: 7,
    players: [
      { id: 'p1', name: 'One', token },
      { id: 'p2', name: 'Two', token: others[0] },
    ],
    config: { skills: true, events: false },
  });
}

describe('new Fortune cards', () => {
  it('TRADE_DEAL buys a rival country in your colour group at what they invested', () => {
    const s = draw('TRADE_DEAL', (g) => own(own(g, 'p1', [VIETNAM]), 'p2', [PHILIPPINES], 1));
    expect(s.pending).toEqual({ type: 'DEAL', playerId: 'p1', tiles: [PHILIPPINES] });
    const before = { p1: player(s, 'p1').cash, p2: player(s, 'p2').cash };
    const next = act(s, { type: 'PICK_TILE', tile: PHILIPPINES });
    const price = levelCost(propertyTile(PHILIPPINES), 1);
    expect(next.properties[PHILIPPINES]).toMatchObject({ owner: 'p1', level: 1 });
    expect(player(next, 'p1').cash).toBe(before.p1 - price);
    expect(player(next, 'p2').cash).toBe(before.p2 + price);
    expect(eventTypes(next)).toContain('DEAL');
  });

  it('TRADE_DEAL does nothing without a rival country in one of your groups', () => {
    const s = draw('TRADE_DEAL', (g) => own(own(g, 'p1', [VIETNAM]), 'p2', [INDIA]));
    expect(s.pending).toEqual({ type: 'ROLL', playerId: 'p2' });
  });

  it('a shield blocks a Trade Deal', () => {
    const s = draw('TRADE_DEAL', (g) => {
      own(own(g, 'p1', [VIETNAM]), 'p2', [PHILIPPINES]);
      player(g, 'p2').shields = 1;
      return g;
    });
    const next = act(s, { type: 'PICK_TILE', tile: PHILIPPINES });
    expect(next.properties[PHILIPPINES].owner).toBe('p2');
    expect(player(next, 'p2').shields).toBe(0);
  });

  it("TYPHOON knocks a level off a rival's country but spares Landmarks", () => {
    const s = draw('TYPHOON', (g) => own(own(g, 'p2', [INDIA], 2), 'p2', [TURKEY], 4));
    expect(s.pending).toEqual({ type: 'TYPHOON', playerId: 'p1', tiles: [INDIA] });
    const next = act(s, { type: 'PICK_TILE', tile: INDIA });
    expect(next.properties[INDIA].level).toBe(1);
    expect(next.events).toContainEqual({ type: 'DEMOLISHED', playerId: 'p1', ownerId: 'p2', tile: INDIA, from: 2, to: 1 });
  });

  it('BIRTHDAY collects from every other player', () => {
    const before = game(3).players.map((p) => p.cash);
    const s = draw('BIRTHDAY', undefined, 3);
    const gift = FORTUNE_AMOUNTS.BIRTHDAY;
    expect(s.players.map((p) => p.cash)).toEqual([before[0] + 2 * gift, before[1] - gift, before[2] - gift]);
  });

  it('TAILWIND sails ahead and resolves the new tile', () => {
    const s = draw('TAILWIND');
    expect(player(s, 'p1').position).toBe(3 + FORTUNE_AMOUNTS.TAILWIND);
    expect(s.pending).toMatchObject({ type: 'BUY', tile: TURKEY });
  });

  it('HOMEWARD goes to START, pays salary and counts a lap', () => {
    const s = draw('HOMEWARD');
    expect(player(s, 'p1')).toMatchObject({ position: CORNER.START, laps: 1, cash: ECONOMY.startingCash + ECONOMY.salary });
  });

  it('INSURANCE waives the next rent', () => {
    const insured = draw('INSURANCE');
    expect(player(insured, 'p1').insurance).toBe(1);
    const s = own(game(), 'p2', [PYRAMIDS]);
    player(s, 'p1').insurance = 1;
    const next = roll(s, 2, 3);
    expect(player(next, 'p1').cash).toBe(ECONOMY.startingCash);
    expect(player(next, 'p1').insurance).toBe(0);
    expect(eventTypes(next)).toContain('RENT_WAIVED');
    expect(eventTypes(next)).not.toContain('RENT_PAID');
  });

  it('STREET_FESTIVAL opens the festival picker', () => {
    const s = draw('STREET_FESTIVAL', (g) => own(g, 'p1', [INDIA]));
    expect(s.pending).toEqual({ type: 'FESTIVAL', playerId: 'p1', tiles: [INDIA] });
  });
});

describe('world events', () => {
  /** Plays one full round of a 2-player game: both players roll onto the Pyramids and pass. */
  const fullRound = (s: GameState) => act(roll(act(roll(s, 2, 3), { type: 'PASS' }), 2, 3), { type: 'PASS' });

  it(`draws an event on round ${WORLD.firstRound} that lasts ${WORLD.length} rounds`, () => {
    const s = game(2, { events: true });
    s.round = WORLD.firstRound - 1;
    s.world = { deck: ['GOLD_RUSH'], next: 0, active: null };
    const next = fullRound(s);
    expect(next.round).toBe(WORLD.firstRound);
    expect(next.world.active).toEqual({ id: 'GOLD_RUSH', until: WORLD.firstRound + WORLD.length - 1 });
    expect(eventTypes(next)).toContain('WORLD_EVENT');
  });

  it('ends the event after its last round', () => {
    const s = withEvent(game(2, { events: true }), 'GOLD_RUSH', { until: 1 });
    const next = fullRound(s);
    expect(next.world.active).toBeNull();
    expect(next.events).toContainEqual({ type: 'WORLD_EVENT_ENDED', event: 'GOLD_RUSH' });
  });

  it('Tourist Season picks a colour group and doubles its rent', () => {
    const s = game(2, { events: true });
    s.round = WORLD.firstRound - 1;
    s.world = { deck: ['TOURIST_SEASON'], next: 0, active: null };
    expect(fullRound(s).world.active?.group).toBeGreaterThanOrEqual(1);
    const plain = own(game(), 'p2', [INDIA]);
    expect(rentFor(withEvent(structuredClone(plain), 'TOURIST_SEASON', { group: 2 }), INDIA)).toBe(rentFor(plain, INDIA) * WORLD.touristRent);
    expect(rentFor(withEvent(structuredClone(plain), 'TOURIST_SEASON', { group: 1 }), INDIA)).toBe(rentFor(plain, INDIA));
  });

  it('Gold Rush doubles the START salary', () => {
    const s = withEvent(placeAt(game(), 'p1', 30), 'GOLD_RUSH');
    expect(player(roll(s, 1, 2), 'p1').cash).toBe(ECONOMY.startingCash + ECONOMY.salary * WORLD.goldRushSalary);
  });

  it('Construction Boom discounts buildings but not land', () => {
    const s = withEvent(game(), 'CONSTRUCTION_BOOM');
    player(s, 'p1').laps = 2;
    const tile = propertyTile(INDIA);
    const [land, house] = buyOptions(tile, player(s, 'p1'), WORLD.constructionRate);
    expect(land.cost).toBe(tile.price);
    expect(house.cost).toBe(levelCost(tile, 1, WORLD.constructionRate));
    expect(house.cost).toBeLessThan(levelCost(tile, 1));
    const landed = roll(placeAt(s, 'p1', 1), 1, 2);
    expect(landed.pending).toMatchObject({ type: 'BUY', tile: INDIA, options: [land, house, expect.anything(), expect.anything()] });
  });

  it('Market Crash removes the takeover markup', () => {
    const s = own(game(), 'p2', [MEXICO], 2);
    expect(takeoverCost(withEvent(s, 'MARKET_CRASH'), MEXICO)).toBe(investedValue(s, MEXICO));
  });

  it('Wonder Week doubles Wonder rent', () => {
    const s = own(game(), 'p2', [PYRAMIDS]);
    expect(rentFor(withEvent(structuredClone(s), 'WONDER_WEEK'), PYRAMIDS)).toBe(rentFor(s, PYRAMIDS) * WORLD.wonderRent);
  });

  it('classic games never draw events', () => {
    const s = game();
    s.round = WORLD.firstRound - 1;
    expect(fullRound(s).world.active).toBeNull();
  });
});

describe('explorer skills', () => {
  it('Corgi (Homecoming) earns a bonus on passing START', () => {
    const s = placeAt(skilled('corgi'), 'p1', 30);
    const next = roll(s, 1, 2);
    expect(player(next, 'p1').cash).toBe(ECONOMY.startingCash + ECONOMY.salary + SKILLS.homecomingBonus);
    expect(next.events).toContainEqual({ type: 'SKILL', playerId: 'p1', skill: 'HOMECOMING', amount: SKILLS.homecomingBonus });
  });

  it('Cat (Sharp Eye) hits the aimed parity more often', () => {
    const rate = (s: GameState) => {
      let hits = 0;
      for (let i = 1; i <= 2_000; i++) {
        const e = step({ ...s, rng: (i * 2_654_435_761) >>> 0 }, { type: 'ROLL', playerId: 'p1', aim: 'odd' }).events[0];
        if (e.type === 'ROLLED' && e.roll.total % 2 === 1) hits++;
      }
      return hits / 2_000;
    };
    expect(rate(skilled('cat'))).toBeGreaterThan(0.66);
    expect(rate(skilled('corgi'))).toBeLessThan(0.65);
  });

  it('Penguin (Icebreaker) is stranded for fewer turns and pays less bail', () => {
    const s = roll(placeAt(skilled('penguin'), 'p1', 5), 1, 2);
    expect(player(s, 'p1').strandedTurns).toBe(SKILLS.icebreakerTurns);
    const next = act(act(roll(s, 2, 3), { type: 'PASS' }), { type: 'PAY_BAIL' });
    expect(player(next, 'p1').cash).toBe(ECONOMY.startingCash - SKILLS.icebreakerBail);
  });

  it('Turtle (Thick Shell) pays less rent', () => {
    const s = own(skilled('turtle'), 'p2', [PYRAMIDS]);
    const rent = rentFor(s, PYRAMIDS);
    const next = roll(s, 2, 3);
    expect(player(next, 'p1').cash).toBe(ECONOMY.startingCash - rent * SKILLS.thickShellRent);
  });

  it('skills are off in classic games', () => {
    const s = placeAt(game(), 'p1', 30);
    expect(player(roll(s, 1, 2), 'p1').cash).toBe(ECONOMY.startingCash + ECONOMY.salary);
  });
});
