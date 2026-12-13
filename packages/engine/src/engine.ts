import { BOARD, CORNER, TILE_COUNT, isCountry, isProperty, propertyTile, tileAt } from './data/board.js';
import { ECONOMY } from './data/economy.js';
import { FORTUNE_AMOUNTS, FORTUNE_DECK, type FortuneCardId } from './data/fortune.js';
import { nextRandom } from './rng.js';
import {
  buyOptions,
  investedValue,
  levelCost,
  netWorth,
  ownedCountries,
  ownedTiles,
  ownershipWin,
  propertyValue,
  rentFor,
  round10,
  takeoverCost,
  upgradeCost,
  upgradeOptions,
} from './rules.js';
import type {
  Action,
  GameConfig,
  GameEvent,
  GameState,
  MoveVia,
  Parity,
  Player,
  PlayerId,
  PropertyTile,
  Roll,
  TokenId,
  WinReason,
} from './types.js';

/** Thrown when an action is not legal in the current state. */
export class RuleError extends Error {
  override name = 'RuleError';
}

export interface NewPlayer {
  id: PlayerId;
  name: string;
  token: TokenId;
}

export interface NewGameOptions {
  seed: number;
  players: NewPlayer[];
  config?: Partial<GameConfig>;
}

export function createGame({ seed, players, config }: NewGameOptions): GameState {
  if (players.length < 2 || players.length > 4) throw new RuleError('A game needs 2 to 4 players');
  if (new Set(players.map((p) => p.id)).size !== players.length) throw new RuleError('Player ids must be unique');
  if (new Set(players.map((p) => p.token)).size !== players.length) throw new RuleError('Tokens must be unique');

  const fullConfig: GameConfig = { maxRounds: ECONOMY.maxRounds, startingCash: ECONOMY.startingCash, ...config };
  const s: GameState = {
    seed: seed >>> 0,
    rng: seed >>> 0,
    config: fullConfig,
    players: players.map((p, seat) => ({
      ...p,
      cash: fullConfig.startingCash + seat * ECONOMY.seatCashBonus,
      position: CORNER.START,
      strandedTurns: 0,
      jetPending: false,
      shields: 0,
      laps: 0,
      bankrupt: false,
    })),
    current: 0,
    round: 1,
    properties: {},
    fortune: { deck: [], next: 0 },
    turn: { doubles: 0, extraRoll: false },
    pending: null,
    winner: null,
    events: [],
  };
  s.fortune.deck = shuffle(s, FORTUNE_DECK);
  beginTurn(s);
  return s;
}

/** Every action the deciding player may take right now. */
export function legalActions(state: GameState): Action[] {
  const p = state.pending;
  if (!p || state.winner) return [];
  const playerId = p.playerId;
  const rolls: Action[] = [
    { type: 'ROLL', playerId },
    { type: 'ROLL', playerId, aim: 'even' },
    { type: 'ROLL', playerId, aim: 'odd' },
  ];
  const pass: Action = { type: 'PASS', playerId };
  switch (p.type) {
    case 'ROLL':
      return rolls;
    case 'STRANDED':
      return p.canPayBail ? [...rolls, { type: 'PAY_BAIL', playerId }] : rolls;
    case 'JET':
      return [...p.tiles.map((tile): Action => ({ type: 'PICK_TILE', playerId, tile })), ...rolls];
    case 'BUY':
      return [...p.options.map((o): Action => ({ type: 'BUY', playerId, level: o.level })), pass];
    case 'UPGRADE':
      return [...p.options.map((o): Action => ({ type: 'BUILD', playerId, level: o.level })), pass];
    case 'TAKEOVER':
      return [{ type: 'TAKEOVER', playerId }, pass];
    case 'FESTIVAL':
    case 'FREE_UPGRADE':
      return [...p.tiles.map((tile): Action => ({ type: 'PICK_TILE', playerId, tile })), pass];
  }
}

/** The safe choice used when a decision times out. */
export function defaultAction(state: GameState): Action {
  const p = state.pending;
  if (!p) throw new RuleError('Game is over');
  return p.type === 'ROLL' || p.type === 'STRANDED' || p.type === 'JET'
    ? { type: 'ROLL', playerId: p.playerId }
    : { type: 'PASS', playerId: p.playerId };
}

const actionKey = (a: Action): string =>
  [a.type, a.playerId, 'aim' in a ? (a.aim ?? '') : '', 'level' in a ? a.level : '', 'tile' in a ? a.tile : ''].join('|');

export const isLegal = (state: GameState, action: Action): boolean =>
  legalActions(state).some((a) => actionKey(a) === actionKey(action));

/** Applies one action and returns the next state; the input is never mutated. */
export function step(state: GameState, action: Action): GameState {
  if (state.winner) throw new RuleError('Game is over');
  if (!isLegal(state, action)) {
    throw new RuleError(`Illegal action ${actionKey(action)} while waiting for ${state.pending?.type} from ${state.pending?.playerId}`);
  }
  const s: GameState = JSON.parse(JSON.stringify(state));
  s.events = [];
  const player = currentPlayer(s);
  const pending = s.pending!;

  switch (action.type) {
    case 'ROLL':
      handleRoll(s, player, action.aim);
      return s;
    case 'PAY_BAIL':
      player.cash -= ECONOMY.bail;
      player.strandedTurns = 0;
      emit(s, { type: 'ESCAPED', playerId: player.id, how: 'bail' });
      s.pending = { type: 'ROLL', playerId: player.id };
      return s;
    case 'BUY': {
      if (pending.type !== 'BUY') break;
      const tile = propertyTile(pending.tile);
      const cost = levelCost(tile, action.level);
      player.cash -= cost;
      s.properties[tile.index] = { owner: player.id, level: action.level, festival: 0 };
      emit(s, { type: 'BOUGHT', playerId: player.id, tile: tile.index, level: action.level, cost });
      if (!checkOwnershipWin(s, player)) finishLanding(s);
      return s;
    }
    case 'BUILD': {
      if (pending.type !== 'UPGRADE') break;
      const prop = s.properties[pending.tile];
      const cost = upgradeCost(propertyTile(pending.tile), prop.level, action.level);
      player.cash -= cost;
      emit(s, { type: 'BUILT', playerId: player.id, tile: pending.tile, from: prop.level, to: action.level, cost });
      prop.level = action.level;
      finishLanding(s);
      return s;
    }
    case 'TAKEOVER': {
      if (pending.type !== 'TAKEOVER') break;
      const prop = s.properties[pending.tile];
      const owner = playerById(s, prop.owner);
      if (owner.shields > 0) {
        owner.shields -= 1;
        emit(s, { type: 'TAKEOVER_BLOCKED', playerId: player.id, ownerId: owner.id, tile: pending.tile });
        finishLanding(s);
        return s;
      }
      player.cash -= pending.cost;
      owner.cash += pending.cost;
      prop.owner = player.id;
      emit(s, { type: 'TAKEOVER', playerId: player.id, fromId: owner.id, tile: pending.tile, cost: pending.cost });
      if (!checkOwnershipWin(s, player)) offerUpgrade(s, player, pending.tile);
      return s;
    }
    case 'PICK_TILE':
      if (pending.type === 'JET') {
        player.jetPending = false;
        s.turn.extraRoll = false;
        moveTo(s, player, action.tile, 'jet', action.tile < player.position);
        resolveLanding(s);
      } else if (pending.type === 'FESTIVAL') {
        const prop = s.properties[action.tile];
        prop.festival = Math.min(prop.festival + 1, ECONOMY.festivalMaxStacks);
        emit(s, { type: 'FESTIVAL', playerId: player.id, tile: action.tile, multiplier: 2 ** prop.festival });
        finishLanding(s);
      } else if (pending.type === 'FREE_UPGRADE') {
        const prop = s.properties[action.tile];
        const to = (prop.level + 1) as typeof prop.level;
        emit(s, { type: 'BUILT', playerId: player.id, tile: action.tile, from: prop.level, to, cost: 0 });
        prop.level = to;
        finishLanding(s);
      }
      return s;
    case 'PASS':
      finishLanding(s);
      return s;
  }
  throw new RuleError(`Unhandled action ${action.type} for ${pending.type}`);
}

// ---------------------------------------------------------------- turn flow

function beginTurn(s: GameState): void {
  const player = currentPlayer(s);
  emit(s, { type: 'TURN_STARTED', playerId: player.id, round: s.round });
  if (player.jetPending) {
    s.pending = { type: 'JET', playerId: player.id, tiles: BOARD.map((t) => t.index).filter((i) => i !== CORNER.JET) };
  } else if (player.strandedTurns > 0) {
    s.pending = {
      type: 'STRANDED',
      playerId: player.id,
      turnsLeft: player.strandedTurns,
      bail: ECONOMY.bail,
      canPayBail: player.cash >= ECONOMY.bail,
    };
  } else {
    s.pending = { type: 'ROLL', playerId: player.id };
  }
}

/** Ends the current landing: another roll after doubles, otherwise the next player's turn. */
function finishLanding(s: GameState): void {
  if (s.winner) return;
  const player = currentPlayer(s);
  if (!player.bankrupt && s.turn.extraRoll) {
    s.turn.extraRoll = false;
    s.pending = { type: 'ROLL', playerId: player.id };
    return;
  }
  advanceTurn(s);
}

function advanceTurn(s: GameState): void {
  s.turn = { doubles: 0, extraRoll: false };
  let next = s.current;
  let wrapped = false;
  do {
    next = (next + 1) % s.players.length;
    if (next === 0) wrapped = true;
  } while (s.players[next].bankrupt);
  if (wrapped) {
    s.round += 1;
    if (s.round > s.config.maxRounds) return finishByNetWorth(s);
  }
  s.current = next;
  beginTurn(s);
}

function handleRoll(s: GameState, player: Player, aim?: Parity): void {
  const pending = s.pending!;
  const roll = rollDice(s, aim);
  emit(s, { type: 'ROLLED', playerId: player.id, roll });

  if (pending.type === 'STRANDED') {
    if (!roll.doubles) {
      player.strandedTurns -= 1;
      emit(s, { type: 'STILL_STRANDED', playerId: player.id, turnsLeft: player.strandedTurns });
      return finishLanding(s);
    }
    player.strandedTurns = 0;
    emit(s, { type: 'ESCAPED', playerId: player.id, how: 'doubles' });
    moveBy(s, player, roll.total);
    return resolveLanding(s);
  }

  if (pending.type === 'JET') player.jetPending = false;
  s.turn.extraRoll = roll.doubles;
  if (roll.doubles) {
    s.turn.doubles += 1;
    if (s.turn.doubles >= 3) {
      s.turn.extraRoll = false;
      moveTo(s, player, CORNER.ISLAND, 'triple-doubles', false);
      strand(s, player);
      return finishLanding(s);
    }
  }
  moveBy(s, player, roll.total);
  resolveLanding(s);
}

function resolveLanding(s: GameState): void {
  const player = currentPlayer(s);
  const tile = tileAt(player.position);
  if (isProperty(tile)) return landOnProperty(s, player, tile);
  switch (tile.kind) {
    case 'start':
      return finishLanding(s);
    case 'island':
      strand(s, player);
      return finishLanding(s);
    case 'jet':
      player.jetPending = true;
      s.turn.extraRoll = false;
      emit(s, { type: 'JET_READY', playerId: player.id });
      return finishLanding(s);
    case 'festival': {
      const tiles = ownedCountries(s, player.id).filter((i) => s.properties[i].festival < ECONOMY.festivalMaxStacks);
      if (tiles.length === 0) return finishLanding(s);
      s.pending = { type: 'FESTIVAL', playerId: player.id, tiles };
      return;
    }
    case 'tax': {
      const amount = round10(propertyValue(s, player.id) * ECONOMY.taxRate);
      if (amount > 0) {
        const paid = charge(s, player, amount, null);
        emit(s, { type: 'TAX_PAID', playerId: player.id, amount: paid });
      }
      return finishLanding(s);
    }
    case 'fortune':
      return drawFortune(s, player);
  }
}

function landOnProperty(s: GameState, player: Player, tile: PropertyTile): void {
  const prop = s.properties[tile.index];
  if (!prop) {
    const options = buyOptions(tile, player);
    if (options.length === 0) return finishLanding(s);
    s.pending = { type: 'BUY', playerId: player.id, tile: tile.index, options };
    return;
  }
  if (prop.owner === player.id) return offerUpgrade(s, player, tile.index);

  const owner = playerById(s, prop.owner);
  const paid = charge(s, player, rentFor(s, tile.index), owner);
  emit(s, { type: 'RENT_PAID', playerId: player.id, ownerId: owner.id, tile: tile.index, amount: paid });
  if (player.bankrupt) return finishLanding(s);

  if (isCountry(tile) && prop.level < ECONOMY.landmarkLevel) {
    const cost = takeoverCost(s, tile.index);
    if (player.cash >= cost) {
      s.pending = { type: 'TAKEOVER', playerId: player.id, tile: tile.index, cost, ownerId: owner.id };
      return;
    }
  }
  finishLanding(s);
}

function offerUpgrade(s: GameState, player: Player, index: number): void {
  const options = upgradeOptions(s, index, player);
  if (options.length === 0) return finishLanding(s);
  s.pending = { type: 'UPGRADE', playerId: player.id, tile: index, options };
}

function drawFortune(s: GameState, player: Player): void {
  const card = drawCard(s);
  emit(s, { type: 'FORTUNE', playerId: player.id, card });
  switch (card) {
    case 'TAX_REFUND':
      player.cash += FORTUNE_AMOUNTS.TAX_REFUND;
      emit(s, { type: 'CASH', playerId: player.id, amount: FORTUNE_AMOUNTS.TAX_REFUND, reason: 'TAX_REFUND' });
      return finishLanding(s);
    case 'BONUS_SALARY':
      paySalary(s, player);
      return finishLanding(s);
    case 'DONATION': {
      const paid = charge(s, player, FORTUNE_AMOUNTS.DONATION, null);
      emit(s, { type: 'CASH', playerId: player.id, amount: -paid, reason: 'DONATION' });
      return finishLanding(s);
    }
    case 'SHIELD':
      player.shields += 1;
      emit(s, { type: 'SHIELD_GAINED', playerId: player.id, shields: player.shields });
      return finishLanding(s);
    case 'TRAVEL_TICKET':
      moveTo(s, player, CORNER.JET, 'card', false);
      return resolveLanding(s);
    case 'STORM':
      moveTo(s, player, CORNER.ISLAND, 'card', false);
      return resolveLanding(s);
    case 'FREE_UPGRADE': {
      const tiles = ownedCountries(s, player.id).filter((i) => s.properties[i].level < ECONOMY.maxBuyLevel);
      if (tiles.length === 0) return finishLanding(s);
      s.pending = { type: 'FREE_UPGRADE', playerId: player.id, tiles };
      return;
    }
  }
}

// ---------------------------------------------------------------- movement & money

function moveBy(s: GameState, player: Player, steps: number): void {
  const from = player.position;
  const passedStart = from + steps >= TILE_COUNT;
  player.position = (from + steps) % TILE_COUNT;
  emit(s, { type: 'MOVED', playerId: player.id, from, to: player.position, via: 'roll', passedStart });
  if (passedStart) completeLap(s, player);
}

function moveTo(s: GameState, player: Player, to: number, via: MoveVia, passedStart: boolean): void {
  const from = player.position;
  player.position = to;
  emit(s, { type: 'MOVED', playerId: player.id, from, to, via, passedStart });
  if (passedStart) completeLap(s, player);
}

function completeLap(s: GameState, player: Player): void {
  player.laps += 1;
  paySalary(s, player);
}

function paySalary(s: GameState, player: Player): void {
  player.cash += ECONOMY.salary;
  emit(s, { type: 'SALARY', playerId: player.id, amount: ECONOMY.salary });
}

function strand(s: GameState, player: Player): void {
  player.strandedTurns = 3;
  s.turn.extraRoll = false;
  emit(s, { type: 'STRANDED', playerId: player.id, turns: player.strandedTurns });
}

/** Takes money from a player, auto-selling property if short; returns what was actually paid. */
function charge(s: GameState, payer: Player, amount: number, creditor: Player | null): number {
  if (payer.cash < amount) liquidate(s, payer, amount);
  if (payer.cash >= amount) {
    payer.cash -= amount;
    if (creditor) creditor.cash += amount;
    return amount;
  }
  const paid = payer.cash;
  payer.cash = 0;
  if (creditor) creditor.cash += paid;
  declareBankrupt(s, payer, creditor);
  return paid;
}

/** Sells the cheapest properties first until the player can cover the amount. */
function liquidate(s: GameState, player: Player, amount: number): void {
  const tiles = ownedTiles(s, player.id).sort((a, b) => investedValue(s, a) - investedValue(s, b) || a - b);
  for (const index of tiles) {
    if (player.cash >= amount) return;
    const value = round10(investedValue(s, index) * ECONOMY.sellRate);
    delete s.properties[index];
    player.cash += value;
    emit(s, { type: 'SOLD', playerId: player.id, tile: index, amount: value });
  }
}

function declareBankrupt(s: GameState, player: Player, creditor: Player | null): void {
  player.bankrupt = true;
  player.strandedTurns = 0;
  player.jetPending = false;
  for (const index of ownedTiles(s, player.id)) delete s.properties[index];
  emit(s, { type: 'BANKRUPT', playerId: player.id, creditorId: creditor?.id ?? null });
  const alive = s.players.filter((p) => !p.bankrupt);
  if (alive.length === 1) setWinner(s, alive[0].id, 'LAST_STANDING');
}

// ---------------------------------------------------------------- winning

function checkOwnershipWin(s: GameState, player: Player): boolean {
  const reason = ownershipWin(s, player.id);
  if (reason) setWinner(s, player.id, reason);
  return reason !== null;
}

function finishByNetWorth(s: GameState): void {
  s.round = s.config.maxRounds;
  const ranked = s.players
    .filter((p) => !p.bankrupt)
    .map((p, seat) => ({ p, seat, worth: netWorth(s, p) }))
    .sort((a, b) => b.worth - a.worth || b.p.cash - a.p.cash || a.seat - b.seat);
  setWinner(s, ranked[0].p.id, 'RICHEST');
}

function setWinner(s: GameState, playerId: PlayerId, reason: WinReason): void {
  s.winner = { playerId, reason };
  s.pending = null;
  emit(s, { type: 'GAME_OVER', winnerId: playerId, reason });
}

// ---------------------------------------------------------------- helpers

export const currentPlayer = (s: GameState): Player => s.players[s.current];

export function playerById(s: GameState, id: PlayerId): Player {
  const player = s.players.find((p) => p.id === id);
  if (!player) throw new RuleError(`Unknown player ${id}`);
  return player;
}

const emit = (s: GameState, event: GameEvent): void => {
  s.events.push(event);
};

function random(s: GameState): number {
  const [value, next] = nextRandom(s.rng);
  s.rng = next;
  return value;
}

const rollDie = (s: GameState): number => 1 + Math.floor(random(s) * 6);

/** Rolls two dice; an aimed roll that misses its parity may re-roll once. */
function rollDice(s: GameState, aim?: Parity): Roll {
  let dice: [number, number] = [rollDie(s), rollDie(s)];
  const matches = (d: [number, number]) => ((d[0] + d[1]) % 2 === 0 ? 'even' : 'odd') === aim;
  if (aim && !matches(dice) && random(s) < ECONOMY.gaugeRerollChance) dice = [rollDie(s), rollDie(s)];
  const roll: Roll = { dice, total: dice[0] + dice[1], doubles: dice[0] === dice[1] };
  if (aim) roll.aim = aim;
  return roll;
}

function shuffle<T>(s: GameState, items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random(s) * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function drawCard(s: GameState): FortuneCardId {
  if (s.fortune.next >= s.fortune.deck.length) s.fortune = { deck: shuffle(s, FORTUNE_DECK), next: 0 };
  return s.fortune.deck[s.fortune.next++];
}
