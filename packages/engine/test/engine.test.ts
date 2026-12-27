import { describe, expect, it } from 'vitest';
import {
  BOARD,
  CORNER,
  ECONOMY,
  FORTUNE_AMOUNTS,
  FORTUNE_DECK,
  RuleError,
  SIDES,
  WONDER_TILES,
  createGame,
  DEFAULT_SEATS,
  legalActions,
  levelCost,
  netWorth,
  newReaches,
  propertyTile,
  reaches,
  rentFor,
  step,
} from '../src/index.js';
import type { FortuneCardId, GameState } from '../src/index.js';
import { act, eventTypes, game, own, placeAt, player, roll } from './helpers.js';

const VIETNAM = 1;
const PHILIPPINES = 2;
const INDIA = 4;
const PYRAMIDS = 5;
const TURKEY = 6;
const MEXICO = 7;
const BRAZIL = 9;
const ARGENTINA = 10;
const MACHU_PICCHU = 12;
const GREAT_WALL = 20;
const MOAI = 27;
const INDONESIA = 31;

const cost = (tile: number, level: 0 | 1 | 2 | 3 | 4) => levelCost(propertyTile(tile), level);

/** Next player rolls 2+3 onto the Pyramids and passes, to hand the turn on. */
const passTurn = (s: GameState) => act(roll(s, 2, 3), { type: 'PASS' });

function withCard(s: GameState, card: FortuneCardId): GameState {
  s.fortune = { deck: [card], next: 0 };
  return s;
}

describe('createGame', () => {
  it('sets every player on START with starting cash plus a seat bonus', () => {
    const s = game(4);
    expect(s.players.map((p) => p.cash)).toEqual([0, 1, 2, 3].map((seat) => ECONOMY.startingCash + seat * ECONOMY.seatCashBonus));
    expect(s.players.every((p) => p.position === CORNER.START && p.laps === 0)).toBe(true);
    expect(s.pending).toEqual({ type: 'ROLL', playerId: 'p1' });
    expect(s.fortune.deck).toHaveLength(FORTUNE_DECK.length);
  });

  it('is deterministic for the same seed', () => {
    expect(game(4, undefined, 7)).toEqual(game(4, undefined, 7));
  });

  it('rejects bad player lists', () => {
    expect(() => createGame({ seed: 1, players: DEFAULT_SEATS.slice(0, 1) })).toThrow(RuleError);
    expect(() => createGame({ seed: 1, players: [...DEFAULT_SEATS, { id: 'p5', name: 'X', token: 'cat' }] })).toThrow(RuleError);
    expect(() => createGame({ seed: 1, players: [DEFAULT_SEATS[0], { ...DEFAULT_SEATS[1], id: 'p1' }] })).toThrow(RuleError);
    expect(() => createGame({ seed: 1, players: [DEFAULT_SEATS[0], { ...DEFAULT_SEATS[1], token: 'corgi' }] })).toThrow(RuleError);
  });
});

describe('landing on an empty country', () => {
  it('opens the BUY popup with levels capped by laps', () => {
    const s = roll(game(), 1, 3);
    expect(player(s, 'p1').position).toBe(INDIA);
    expect(s.pending).toEqual({
      type: 'BUY',
      playerId: 'p1',
      tile: INDIA,
      options: [
        { level: 0, cost: cost(INDIA, 0) },
        { level: 1, cost: cost(INDIA, 1) },
      ],
    });
  });

  it('offers up to Hotel once enough laps are done', () => {
    const s = game();
    player(s, 'p1').laps = 2;
    const next = roll(s, 1, 3);
    expect(next.pending?.type === 'BUY' && next.pending.options.map((o) => o.level)).toEqual([0, 1, 2, 3]);
  });

  it('BUY takes the money, records the property and ends the turn', () => {
    const s = act(roll(game(), 1, 3), { type: 'BUY', level: 1 });
    expect(player(s, 'p1').cash).toBe(ECONOMY.startingCash - cost(INDIA, 1));
    expect(s.properties[INDIA]).toEqual({ owner: 'p1', level: 1, festival: 0 });
    expect(eventTypes(s)).toEqual(['BOUGHT', 'TURN_STARTED']);
    expect(s.pending).toEqual({ type: 'ROLL', playerId: 'p2' });
  });

  it('PASS leaves the country unowned', () => {
    const s = act(roll(game(), 1, 3), { type: 'PASS' });
    expect(s.properties[INDIA]).toBeUndefined();
    expect(s.pending).toEqual({ type: 'ROLL', playerId: 'p2' });
  });

  it('skips the popup when the player cannot afford even the land', () => {
    const s = game();
    player(s, 'p1').cash = 100;
    expect(roll(s, 1, 3).pending).toEqual({ type: 'ROLL', playerId: 'p2' });
  });

  it('passing START pays salary and counts a lap', () => {
    const s = roll(placeAt(game(), 'p1', 30), 1, 2);
    const p1 = player(s, 'p1');
    expect(p1.position).toBe(VIETNAM);
    expect(p1.cash).toBe(ECONOMY.startingCash + ECONOMY.salary);
    expect(p1.laps).toBe(1);
    expect(s.pending?.type === 'BUY' && s.pending.options.map((o) => o.level)).toEqual([0, 1, 2]);
  });
});

describe('rent and takeover', () => {
  const rivalIndia = (level: 0 | 1 | 2 | 3 | 4 = 1) => own(game(), 'p2', [INDIA], level);

  it('charges rent and then offers a takeover at 1.5x the investment', () => {
    const s = rivalIndia();
    const rent = rentFor(s, INDIA);
    const next = roll(s, 1, 3);
    expect(player(next, 'p1').cash).toBe(ECONOMY.startingCash - rent);
    expect(player(next, 'p2').cash).toBe(s.players[1].cash + rent);
    expect(next.pending).toEqual({ type: 'TAKEOVER', playerId: 'p1', tile: INDIA, cost: cost(INDIA, 1) * 1.5, ownerId: 'p2' });
  });

  it('TAKEOVER moves ownership and money, then ends the turn when nothing can be built', () => {
    const before = roll(rivalIndia(), 1, 3);
    const s = act(before, { type: 'TAKEOVER' });
    const price = cost(INDIA, 1) * 1.5;
    expect(s.properties[INDIA].owner).toBe('p1');
    expect(player(s, 'p1').cash).toBe(player(before, 'p1').cash - price);
    expect(player(s, 'p2').cash).toBe(player(before, 'p2').cash + price);
    expect(s.pending).toEqual({ type: 'ROLL', playerId: 'p2' });
  });

  it('offers an upgrade right after a takeover when laps allow it', () => {
    const s = rivalIndia();
    player(s, 'p1').laps = 2;
    const next = act(roll(s, 1, 3), { type: 'TAKEOVER' });
    expect(next.pending?.type === 'UPGRADE' && next.pending.options.map((o) => o.level)).toEqual([2, 3]);
  });

  it('never offers a takeover of a Landmark', () => {
    const s = roll(rivalIndia(4), 1, 3);
    expect(eventTypes(s)).toContain('RENT_PAID');
    expect(s.pending).toEqual({ type: 'ROLL', playerId: 'p2' });
  });

  it('a shield blocks the takeover and is used up', () => {
    const s = rivalIndia();
    player(s, 'p2').shields = 1;
    const before = roll(s, 1, 3);
    const next = act(before, { type: 'TAKEOVER' });
    expect(next.properties[INDIA].owner).toBe('p2');
    expect(player(next, 'p2').shields).toBe(0);
    expect(player(next, 'p1').cash).toBe(player(before, 'p1').cash);
    expect(eventTypes(next)).toContain('TAKEOVER_BLOCKED');
  });

  it('doubles rent when the owner holds the whole colour group', () => {
    const single = own(game(), 'p2', [INDIA]);
    const group = own(game(), 'p2', [INDIA, TURKEY, MEXICO]);
    expect(rentFor(group, INDIA)).toBe(rentFor(single, INDIA) * ECONOMY.groupRentMultiplier);
  });

  it('scales Wonder rent with how many Wonders the owner holds', () => {
    expect(rentFor(own(game(), 'p2', [PYRAMIDS]), PYRAMIDS)).toBe(ECONOMY.wonderRent[1]);
    expect(rentFor(own(game(), 'p2', [PYRAMIDS, GREAT_WALL]), PYRAMIDS)).toBe(ECONOMY.wonderRent[2]);
  });

  it('upgrading your own country climbs one or more levels', () => {
    const s = own(game(), 'p1', [INDIA], 0);
    player(s, 'p1').laps = 2;
    const popup = roll(s, 1, 3);
    expect(popup.pending?.type).toBe('UPGRADE');
    const built = act(popup, { type: 'BUILD', level: 3 });
    expect(built.properties[INDIA].level).toBe(3);
    expect(player(built, 'p1').cash).toBe(player(s, 'p1').cash - (cost(INDIA, 3) - cost(INDIA, 0)));
  });

  it('only offers the Landmark on a Hotel', () => {
    const s = own(game(), 'p1', [INDIA], 3);
    const popup = roll(s, 1, 3);
    expect(popup.pending?.type === 'UPGRADE' && popup.pending.options).toEqual([{ level: 4, cost: cost(INDIA, 4) - cost(INDIA, 3) }]);
  });
});

describe('doubles and Stranded Island', () => {
  it('doubles give another roll after the landing is resolved', () => {
    const s = act(roll(game(), 2, 2), { type: 'PASS' });
    expect(s.pending).toEqual({ type: 'ROLL', playerId: 'p1' });
    expect(s.turn.doubles).toBe(1);
  });

  it('a third double in a row sends the player to the island', () => {
    const s = game();
    s.turn.doubles = 2;
    const next = roll(s, 3, 3);
    expect(player(next, 'p1').position).toBe(CORNER.ISLAND);
    expect(player(next, 'p1').strandedTurns).toBe(3);
    expect(next.pending).toEqual({ type: 'ROLL', playerId: 'p2' });
  });

  it('landing on the island strands the player', () => {
    const s = roll(placeAt(game(), 'p1', PYRAMIDS), 1, 2);
    expect(player(s, 'p1').strandedTurns).toBe(3);
    expect(eventTypes(s)).toContain('STRANDED');
  });

  it('a stranded player starts their turn with the STRANDED popup', () => {
    const s = passTurn(roll(placeAt(game(), 'p1', PYRAMIDS), 1, 2));
    expect(s.pending).toEqual({ type: 'STRANDED', playerId: 'p1', turnsLeft: 3, bail: ECONOMY.bail, canPayBail: true });
  });

  const stranded = () => passTurn(roll(placeAt(game(), 'p1', PYRAMIDS), 1, 2));

  it('a non-double roll keeps them stranded one turn less', () => {
    const s = roll(stranded(), 1, 2);
    expect(player(s, 'p1').position).toBe(CORNER.ISLAND);
    expect(player(s, 'p1').strandedTurns).toBe(2);
    expect(s.pending?.playerId).toBe('p2');
  });

  it('a double escapes and moves, without an extra roll', () => {
    const s = roll(stranded(), 2, 2);
    expect(player(s, 'p1').position).toBe(MACHU_PICCHU);
    expect(eventTypes(s)).toContain('ESCAPED');
    expect(act(s, { type: 'PASS' }).pending?.playerId).toBe('p2');
  });

  it('paying bail frees the player to roll normally', () => {
    const before = stranded();
    const s = act(before, { type: 'PAY_BAIL' });
    expect(player(s, 'p1').cash).toBe(player(before, 'p1').cash - ECONOMY.bail);
    expect(player(s, 'p1').strandedTurns).toBe(0);
    expect(s.pending).toEqual({ type: 'ROLL', playerId: 'p1' });
  });
});

describe('Jet Travel', () => {
  const jetReady = () => passTurn(roll(placeAt(game(), 'p1', 21), 1, 2));

  it('landing on Jet Travel opens the JET popup next turn', () => {
    const s = jetReady();
    expect(s.pending?.type).toBe('JET');
    expect(s.pending?.type === 'JET' && s.pending.tiles).toHaveLength(BOARD.length - 1);
    expect(s.pending?.type === 'JET' && s.pending.tiles).not.toContain(CORNER.JET);
  });

  it('flying forward lands without salary', () => {
    const s = act(jetReady(), { type: 'PICK_TILE', tile: INDONESIA });
    expect(player(s, 'p1').position).toBe(INDONESIA);
    expect(player(s, 'p1').jetPending).toBe(false);
    expect(eventTypes(s)).not.toContain('SALARY');
    expect(s.pending?.type === 'BUY' && s.pending.tile).toBe(INDONESIA);
  });

  it('flying past START pays salary', () => {
    const before = jetReady();
    const s = act(before, { type: 'PICK_TILE', tile: INDIA });
    expect(player(s, 'p1').cash).toBe(player(before, 'p1').cash + ECONOMY.salary);
    expect(player(s, 'p1').laps).toBe(1);
  });

  it('rolling instead of flying clears the ticket', () => {
    const s = roll(jetReady(), 1, 2);
    expect(player(s, 'p1').position).toBe(27);
    expect(player(s, 'p1').jetPending).toBe(false);
  });
});

describe('Grand Festival', () => {
  it('lets the player double the rent of one of their countries', () => {
    const s = roll(own(placeAt(game(), 'p1', MACHU_PICCHU), 'p1', [INDIA]), 1, 3);
    expect(s.pending).toEqual({ type: 'FESTIVAL', playerId: 'p1', tiles: [INDIA] });
    const base = rentFor(s, INDIA);
    const next = act(s, { type: 'PICK_TILE', tile: INDIA });
    expect(next.properties[INDIA].festival).toBe(1);
    expect(rentFor(next, INDIA)).toBe(base * 2);
  });

  it('skips the popup when there is nothing to host', () => {
    expect(roll(placeAt(game(), 'p1', MACHU_PICCHU), 1, 3).pending?.playerId).toBe('p2');
    const maxed = own(placeAt(game(), 'p1', MACHU_PICCHU), 'p1', [INDIA], 0, ECONOMY.festivalMaxStacks);
    expect(roll(maxed, 1, 3).pending?.playerId).toBe('p2');
  });
});

describe('Tax', () => {
  it('charges a share of the property value', () => {
    const s = roll(own(placeAt(game(), 'p1', 25), 'p1', [INDIA], 1), 1, 2);
    expect(s.events).toContainEqual({ type: 'TAX_PAID', playerId: 'p1', amount: Math.round((cost(INDIA, 1) * ECONOMY.taxRate) / 10) * 10 });
  });
});

describe('Fortune Cards', () => {
  const draw = (card: FortuneCardId, setup: (s: GameState) => GameState = (s) => s) => roll(withCard(setup(game()), card), 1, 2);

  it('STORM sends the player to Stranded Island', () => {
    const s = draw('STORM');
    expect(player(s, 'p1').position).toBe(CORNER.ISLAND);
    expect(player(s, 'p1').strandedTurns).toBe(3);
  });

  it('TRAVEL_TICKET sends the player to Jet Travel', () => {
    const s = draw('TRAVEL_TICKET');
    expect(player(s, 'p1').position).toBe(CORNER.JET);
    expect(player(s, 'p1').jetPending).toBe(true);
  });

  it('FREE_UPGRADE lets the player raise one country a level', () => {
    const s = draw('FREE_UPGRADE', (g) => own(g, 'p1', [INDIA]));
    expect(s.pending).toEqual({ type: 'FREE_UPGRADE', playerId: 'p1', tiles: [INDIA] });
    const next = act(s, { type: 'PICK_TILE', tile: INDIA });
    expect(next.properties[INDIA].level).toBe(1);
    expect(player(next, 'p1').cash).toBe(ECONOMY.startingCash);
  });

  it('cash cards change the balance', () => {
    expect(player(draw('TAX_REFUND'), 'p1').cash).toBe(ECONOMY.startingCash + FORTUNE_AMOUNTS.TAX_REFUND);
    expect(player(draw('DONATION'), 'p1').cash).toBe(ECONOMY.startingCash - FORTUNE_AMOUNTS.DONATION);
    expect(player(draw('BONUS_SALARY'), 'p1').cash).toBe(ECONOMY.startingCash + ECONOMY.salary);
    expect(player(draw('BONUS_SALARY'), 'p1').laps).toBe(0);
  });

  it('SHIELD adds a takeover shield', () => {
    expect(player(draw('SHIELD'), 'p1').shields).toBe(1);
  });

  it('reshuffles the full deck once it runs out', () => {
    const s = game();
    s.fortune = { deck: ['SHIELD'], next: 1 };
    const next = roll(s, 1, 2);
    expect(next.fortune.deck).toHaveLength(FORTUNE_DECK.length);
    expect(next.fortune.next).toBe(1);
  });
});

describe('bankruptcy', () => {
  function broke(players: number) {
    const s = own(own(placeAt(game(players), 'p1', 28), 'p2', [INDONESIA], 4), 'p1', [VIETNAM]);
    player(s, 'p1').cash = 100;
    return s;
  }

  it('hands everything over, pays the owner in full with the help of the bank and ends a 2-player game', () => {
    const start = broke(2);
    const rent = rentFor(start, INDONESIA);
    const s = roll(start, 1, 2);
    expect(player(s, 'p1').bankrupt).toBe(true);
    expect(player(s, 'p1').cash).toBe(0);
    expect(s.properties[VIETNAM]).toEqual({ owner: 'p2', level: 0, festival: 0 });
    expect(player(s, 'p2').cash).toBe(ECONOMY.startingCash + ECONOMY.seatCashBonus + rent);
    expect(s.events).toContainEqual({ type: 'RENT_PAID', playerId: 'p1', ownerId: 'p2', tile: INDONESIA, amount: rent, covered: rent - 100 });
    const order = eventTypes(s);
    expect(order.indexOf('RENT_PAID')).toBeLessThan(order.indexOf('BANKRUPT'));
    expect(s.winner).toEqual({ playerId: 'p2', reason: 'LAST_STANDING' });
    expect(s.pending).toBeNull();
  });

  it('leaves the places as they stand to whoever the debt was to, which can win them the match', () => {
    const s = own(own(broke(3), 'p1', [PHILIPPINES], 2), 'p2', [TURKEY, MEXICO, BRAZIL, ARGENTINA]);
    s.properties[INDONESIA].owner = 'p2';
    const rich = roll(s, 1, 2);
    expect(rich.events).toContainEqual({ type: 'INHERITED', playerId: 'p2', fromId: 'p1', tiles: [VIETNAM, PHILIPPINES] });
    expect(eventTypes(rich)).not.toContain('SOLD');
    expect(rich.properties[PHILIPPINES]).toEqual({ owner: 'p2', level: 2, festival: 0 });
    expect(rich.winner).toBeNull();

    own(s, 'p2', [INDIA]);
    expect(roll(s, 1, 2).winner).toEqual({ playerId: 'p2', reason: 'TRIPLE_CROWN' });
  });

  it('sells to the bank when the bank is owed', () => {
    const s = own(placeAt(game(3), 'p1', 28 - 3), 'p1', [VIETNAM]);
    player(s, 'p1').cash = 0;
    const taxed = roll(s, 1, 2);
    expect(eventTypes(taxed)).not.toContain('INHERITED');
  });

  it('skips bankrupt players in later rounds', () => {
    let s = roll(broke(3), 1, 2);
    expect(s.winner).toBeNull();
    expect(s.pending?.playerId).toBe('p2');
    s = passTurn(s);
    expect(s.pending?.playerId).toBe('p3');
    s = passTurn(s);
    expect(s.pending?.playerId).toBe('p2');
    expect(s.round).toBe(2);
  });

  it('auto-sells the cheapest property first when that is enough', () => {
    const s = own(own(game(), 'p1', [VIETNAM, PHILIPPINES]), 'p2', [INDIA]);
    player(s, 'p1').cash = 0;
    const next = roll(s, 1, 3);
    const proceeds = (cost(VIETNAM, 0) + cost(PHILIPPINES, 0)) * ECONOMY.sellRate;
    expect(player(next, 'p1').bankrupt).toBe(false);
    expect(player(next, 'p1').cash).toBe(proceeds - rentFor(s, INDIA));
    expect(player(next, 'p2').cash).toBe(player(s, 'p2').cash + rentFor(s, INDIA));
    expect(next.events.find((e) => e.type === 'RENT_PAID')).not.toHaveProperty('covered');
    expect(next.events.filter((e) => e.type === 'SOLD').map((e) => e.type === 'SOLD' && e.tile)).toEqual([VIETNAM, PHILIPPINES]);
  });
});

describe('win conditions', () => {
  it('Triple Crown: completing a third colour group', () => {
    const s = act(roll(own(placeAt(game(), 'p1', MEXICO), 'p1', [VIETNAM, PHILIPPINES, INDIA, TURKEY, MEXICO, BRAZIL]), 1, 2), {
      type: 'BUY',
      level: 0,
    });
    expect(s.winner).toEqual({ playerId: 'p1', reason: 'TRIPLE_CROWN' });
    expect(s.pending).toBeNull();
  });

  it('Side Sweep: owning every country on one side, Wonder or not', () => {
    const [last, ...rest] = [...SIDES[0]].reverse();
    expect(SIDES[0]).not.toContain(PYRAMIDS);
    const s = act(roll(own(placeAt(game(), 'p1', last - 3), 'p1', rest), 1, 2), { type: 'BUY', level: 0 });
    expect(s.winner).toEqual({ playerId: 'p1', reason: 'SIDE_SWEEP' });
  });

  it('Wonder Collector: owning all four Wonders', () => {
    const s = act(roll(own(game(), 'p1', [MACHU_PICCHU, GREAT_WALL, MOAI]), 2, 3), { type: 'BUY', level: 0 });
    expect(s.winner).toEqual({ playerId: 'p1', reason: 'WONDER_COLLECTOR' });
  });

  it('a takeover can complete the winning set', () => {
    const s = own(own(placeAt(game(), 'p1', MEXICO), 'p1', [VIETNAM, PHILIPPINES, INDIA, TURKEY, MEXICO, BRAZIL]), 'p2', [ARGENTINA]);
    const next = act(roll(s, 1, 2), { type: 'TAKEOVER' });
    expect(next.winner).toEqual({ playerId: 'p1', reason: 'TRIPLE_CROWN' });
  });

  it('the richest player wins at the round limit', () => {
    let s = act(roll(game(2, { maxRounds: 1 }), 1, 3), { type: 'BUY', level: 0 });
    s = passTurn(s);
    expect(s.winner).toEqual({ playerId: 'p2', reason: 'RICHEST' });
    expect(netWorth(s, player(s, 'p2'))).toBeGreaterThan(netWorth(s, player(s, 'p1')));
  });
});

describe('engine guarantees', () => {
  it('rejects actions from the wrong player or of the wrong kind', () => {
    const s = game();
    expect(() => step(s, { type: 'ROLL', playerId: 'p2' })).toThrow(RuleError);
    expect(() => step(s, { type: 'BUY', playerId: 'p1', level: 0 })).toThrow(RuleError);
    expect(() => act(roll(s, 1, 3), { type: 'BUY', level: 3 })).toThrow(RuleError);
  });

  it('rejects any action once the game is over', () => {
    const ended: GameState = { ...game(), winner: { playerId: 'p2', reason: 'LAST_STANDING' }, pending: null };
    expect(() => step(ended, { type: 'ROLL', playerId: 'p1' })).toThrow(RuleError);
  });

  it('never mutates the input state', () => {
    const s = game();
    const snapshot = JSON.stringify(s);
    roll(s, 1, 3);
    expect(JSON.stringify(s)).toBe(snapshot);
  });

  it('only lists actions for the deciding player', () => {
    const s = roll(game(4), 1, 3);
    expect(legalActions(s).every((a) => a.playerId === s.pending?.playerId)).toBe(true);
  });

  it('the dice gauge raises the chance of the aimed parity', () => {
    const base = game();
    let aimedEven = 0;
    let plainEven = 0;
    const n = 3_000;
    for (let i = 1; i <= n; i++) {
      const rng = (i * 2_654_435_761) >>> 0;
      const aimed = step({ ...base, rng }, { type: 'ROLL', playerId: 'p1', aim: 'even' }).events[0];
      const plain = step({ ...base, rng }, { type: 'ROLL', playerId: 'p1' }).events[0];
      if (aimed.type === 'ROLLED' && aimed.roll.total % 2 === 0) aimedEven++;
      if (plain.type === 'ROLLED' && plain.roll.total % 2 === 0) plainEven++;
    }
    expect(plainEven / n).toBeGreaterThan(0.45);
    expect(plainEven / n).toBeLessThan(0.55);
    expect(aimedEven / n).toBeGreaterThan(0.58);
  });
});

describe('one tile from winning', () => {
  it('names the tile and the win, and drops tiles nobody can take', () => {
    const s = own(game(3), 'p1', [MACHU_PICCHU, GREAT_WALL]);
    expect(reaches(s, 'p1')).toEqual([]);
    own(s, 'p1', [MOAI]);
    const last = WONDER_TILES.find((t) => !s.properties[t])!;
    expect(reaches(s, 'p1')).toEqual([{ tile: last, reason: 'WONDER_COLLECTOR' }]);
    // A rival's Wonder is out of reach for good; a rival's country is not, until it is a Landmark.
    expect(reaches(own(s, 'p2', [last]), 'p1')).toEqual([]);
    const [target, ...rest] = SIDES[2];
    const t = own(own(game(3), 'p1', [...rest]), 'p2', [target], 3);
    expect(reaches(t, 'p1')).toEqual([{ tile: target, reason: 'SIDE_SWEEP' }]);
    expect(reaches(own(t, 'p2', [target], 4), 'p1')).toEqual([]);
  });

  it('is news once per way to win', () => {
    const before = own(game(3), 'p1', [MACHU_PICCHU, GREAT_WALL]);
    const after = own(structuredClone(before), 'p1', [MOAI]);
    expect(newReaches(before, after).map((r) => r.playerId)).toEqual(['p1']);
    expect(newReaches(after, own(structuredClone(after), 'p1', [VIETNAM]))).toEqual([]);
  });

  it('names only the way that has just opened', () => {
    const before = own(own(game(2), 'p1', [17, 21, 22, 23]), 'p1', [MACHU_PICCHU, GREAT_WALL]);
    expect(reaches(before, 'p1').map((r) => r.reason)).toEqual(['SIDE_SWEEP']);
    const after = own(structuredClone(before), 'p1', [MOAI]);
    expect(newReaches(before, after)).toEqual([{ playerId: 'p1', reaches: [{ tile: PYRAMIDS, reason: 'WONDER_COLLECTOR' }] }]);
  });

  it('counts partners as one', () => {
    const before = own(own(game(4, { teams: true }), 'p1', [MACHU_PICCHU]), 'p3', [GREAT_WALL]);
    const after = own(structuredClone(before), 'p3', [MOAI]);
    expect(newReaches(before, after)).toHaveLength(1);
  });
});
