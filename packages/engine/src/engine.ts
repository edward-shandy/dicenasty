import { BOARD, CORNER, GROUPS, TILE_COUNT, isCountry, isProperty, propertyTile, tileAt } from './data/board.js';
import { ECONOMY } from './data/economy.js';
import { FORTUNE_AMOUNTS, FORTUNE_DECK, type FortuneCardId } from './data/fortune.js';
import { DICE, LUCK, LUCK_OF, luckChance, type CardLuckId, type DieRules, type Gear } from './data/gear.js';
import { SKILLS, WORLD, WORLD_DECK, type WorldEventId } from './data/world.js';
import { nextRandom } from './rng.js';
import {
  allied,
  buyOptions,
  characterOf,
  gearOf,
  hasSkill,
  investedValue,
  levelCost,
  netWorth,
  ownedTiles,
  ownershipWin,
  partnerOf,
  priceRate,
  propertyValue,
  rentFor,
  round10,
  sideCountries,
  sideWorth,
  takeoverCost,
  upgradeCost,
  upgradeOptions,
  worldEvent,
} from './rules.js';
import type {
  Action,
  CountryTile,
  GameConfig,
  GameEvent,
  GameState,
  MoveVia,
  Parity,
  Player,
  PlayerId,
  PropertyTile,
  Roll,
  TeamId,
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
  gear?: Gear;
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

  const fullConfig: GameConfig = { maxRounds: ECONOMY.maxRounds, startingCash: ECONOMY.startingCash, skills: true, events: true, teams: false, ...config };
  if (fullConfig.teams && players.length !== 4) throw new RuleError('2v2 needs four players');
  const s: GameState = {
    seed: seed >>> 0,
    rng: seed >>> 0,
    config: fullConfig,
    players: players.map((p, seat) => ({
      ...p,
      cash: fullConfig.startingCash + (fullConfig.teams ? ECONOMY.teamSeatCash[seat] : seat * ECONOMY.seatCashBonus),
      position: CORNER.START,
      strandedTurns: 0,
      jetPending: false,
      shields: 0,
      insurance: 0,
      laps: 0,
      bankrupt: false,
      ...(fullConfig.teams ? { team: (seat % 2) as TeamId, lifelineUsed: false } : {}),
    })),
    current: 0,
    round: 1,
    properties: {},
    fortune: { deck: [], next: 0 },
    world: { deck: [], next: 0, active: null },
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
    case 'DEAL':
    case 'TYPHOON':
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
      player.cash -= bailFor(s, player);
      player.strandedTurns = 0;
      emit(s, { type: 'ESCAPED', playerId: player.id, how: 'bail' });
      s.pending = { type: 'ROLL', playerId: player.id };
      return s;
    case 'BUY': {
      if (pending.type !== 'BUY') break;
      const tile = propertyTile(pending.tile);
      const cost = levelCost(tile, action.level, priceRate(s, player, tile));
      player.cash -= cost;
      s.properties[tile.index] = { owner: player.id, level: action.level, festival: 0 };
      emit(s, { type: 'BOUGHT', playerId: player.id, tile: tile.index, level: action.level, cost });
      if (!checkOwnershipWin(s, player)) finishLanding(s);
      return s;
    }
    case 'BUILD': {
      if (pending.type !== 'UPGRADE') break;
      const prop = s.properties[pending.tile];
      const tile = propertyTile(pending.tile);
      const price = upgradeCost(tile, prop.level, action.level, priceRate(s, player, tile));
      const cost = lucky(s, player, 'ENCORE') ? 0 : price;
      if (cost < price) emit(s, { type: 'LUCK', playerId: player.id, luck: 'ENCORE', amount: price });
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
      if (lucky(s, owner, 'MAGMA_ARMOR')) {
        emit(s, { type: 'LUCK', playerId: owner.id, luck: 'MAGMA_ARMOR', amount: 0 });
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
      } else if (pending.type === 'DEAL') {
        tradeDeal(s, player, action.tile);
      } else if (pending.type === 'TYPHOON') {
        const prop = s.properties[action.tile];
        const to = (prop.level - 1) as typeof prop.level;
        emit(s, { type: 'DEMOLISHED', playerId: player.id, ownerId: prop.owner, tile: action.tile, from: prop.level, to });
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
      bail: bailFor(s, player),
      canPayBail: player.cash >= bailFor(s, player),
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
    updateWorld(s);
  }
  s.current = next;
  beginTurn(s);
}

/** At the start of a round: ends a world event that ran its course and draws the next one when due. */
function updateWorld(s: GameState): void {
  if (!s.config.events) return;
  const active = s.world.active;
  if (active && s.round > active.until) {
    s.world.active = null;
    emit(s, { type: 'WORLD_EVENT_ENDED', event: active.id });
  }
  if (s.round < WORLD.firstRound || (s.round - WORLD.firstRound) % WORLD.every !== 0) return;
  if (s.world.next >= s.world.deck.length) s.world = { ...s.world, deck: shuffle(s, WORLD_DECK), next: 0 };
  const id: WorldEventId = s.world.deck[s.world.next++];
  const event = { id, until: Math.min(s.round + WORLD.length - 1, s.config.maxRounds) } as NonNullable<GameState['world']['active']>;
  if (id === 'TOURIST_SEASON') event.group = (1 + Math.floor(random(s) * Object.keys(GROUPS).length)) as typeof event.group;
  s.world.active = event;
  emit(s, { type: 'WORLD_EVENT', event });
}

const bailFor = (s: GameState, player: Player): number => (hasSkill(s, player, 'ICEBREAKER') ? SKILLS.icebreakerBail : round10(ECONOMY.bail * (dieOf(s, player).bail ?? 1)));

function handleRoll(s: GameState, player: Player, aim?: Parity): void {
  const pending = s.pending!;
  const die = dieOf(s, player);
  const roll = rollDice(s, aim, (hasSkill(s, player, 'SHARP_EYE') ? SKILLS.sharpEyeReroll : ECONOMY.gaugeRerollChance) + (die.aim ?? 0));
  const charmed = !roll.doubles && die.luck > 0 && random(s) < die.luck;
  if (charmed) {
    const side = rollDie(s);
    Object.assign(roll, { dice: [side, side], total: side * 2, doubles: true });
  }
  emit(s, { type: 'ROLLED', playerId: player.id, roll });
  if (charmed) emit(s, { type: 'LUCK', playerId: player.id, luck: 'DIE', amount: 0 });
  if (roll.doubles && die.doubleCash) {
    player.cash += die.doubleCash;
    emit(s, { type: 'DIE_BONUS', playerId: player.id, die: player.gear!.die!, amount: die.doubleCash });
  }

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
    // Three in a row always end the streak; the dearest dice only spare their owner the island.
    if (s.turn.doubles >= 3) s.turn.extraRoll = false;
    if (s.turn.doubles >= 3 && !die.keepsRolling) {
      moveTo(s, player, CORNER.ISLAND, 'triple-doubles', false);
      strand(s, player);
      return finishLanding(s);
    }
  }
  if (lucky(s, player, 'TREASURE_TIDE')) {
    player.cash += LUCK.tideBonus;
    emit(s, { type: 'LUCK', playerId: player.id, luck: 'TREASURE_TIDE', amount: LUCK.tideBonus });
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
      const tiles = sideCountries(s, player.id).filter((i) => s.properties[i].festival < ECONOMY.festivalMaxStacks);
      if (tiles.length === 0) return finishLanding(s);
      s.pending = { type: 'FESTIVAL', playerId: player.id, tiles };
      return;
    }
    case 'tax': {
      if (hasSkill(s, player, 'ICEBREAKER')) {
        emit(s, { type: 'SKILL', playerId: player.id, skill: 'ICEBREAKER', amount: round10(propertyValue(s, player.id) * ECONOMY.taxRate) });
        return finishLanding(s);
      }
      const amount = round10(propertyValue(s, player.id) * ECONOMY.taxRate);
      if (amount > 0) {
        charge(s, player, amount, null, (paid) => emit(s, { type: 'TAX_PAID', playerId: player.id, amount: paid }));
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
    const options = buyOptions(tile, player, priceRate(s, player, tile));
    if (options.length === 0) return finishLanding(s);
    s.pending = { type: 'BUY', playerId: player.id, tile: tile.index, options };
    return;
  }
  if (prop.owner === player.id) return offerUpgrade(s, player, tile.index);
  if (allied(s, prop.owner, player.id)) {
    emit(s, { type: 'FREE_STAY', playerId: player.id, ownerId: prop.owner, tile: tile.index });
    return offerUpgrade(s, player, tile.index);
  }

  const owner = playerById(s, prop.owner);
  let rent = rentFor(s, tile.index);
  // Slipping away comes first, so it never wastes an insurance card.
  if (lucky(s, player, 'SLIP_AWAY')) {
    emit(s, { type: 'LUCK', playerId: player.id, luck: 'SLIP_AWAY', amount: rent });
  } else if (player.insurance > 0) {
    player.insurance -= 1;
    emit(s, { type: 'RENT_WAIVED', playerId: player.id, ownerId: owner.id, tile: tile.index, amount: rent });
  } else {
    if (lucky(s, owner, 'ERUPTION')) {
      const more = round10(rent * LUCK.eruptionRent) - rent;
      rent += more;
      emit(s, { type: 'LUCK', playerId: owner.id, luck: 'ERUPTION', amount: more });
    }
    if (lucky(s, player, 'PETAL_GUARD')) {
      const saved = rent - round10(rent * LUCK.petalRent);
      rent -= saved;
      emit(s, { type: 'LUCK', playerId: player.id, luck: 'PETAL_GUARD', amount: saved });
    }
    if (hasSkill(s, player, 'THICK_SHELL')) {
      const saved = rent - round10(rent * SKILLS.thickShellRent);
      rent -= saved;
      if (saved > 0) emit(s, { type: 'SKILL', playerId: player.id, skill: 'THICK_SHELL', amount: saved });
    }
    charge(s, player, rent, owner, (amount, covered) => emit(s, { type: 'RENT_PAID', playerId: player.id, ownerId: owner.id, tile: tile.index, amount, ...(covered && { covered }) }));
    if (player.bankrupt) return finishLanding(s);
  }

  if (isCountry(tile) && prop.level < ECONOMY.landmarkLevel) {
    const cost = takeoverCost(s, tile.index, player);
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
  if (lucky(s, player, 'LUCKY_PAW')) {
    player.cash += LUCK.pawBonus;
    emit(s, { type: 'LUCK', playerId: player.id, luck: 'LUCKY_PAW', amount: LUCK.pawBonus });
  }
  switch (card) {
    case 'TAX_REFUND':
      player.cash += FORTUNE_AMOUNTS.TAX_REFUND;
      emit(s, { type: 'CASH', playerId: player.id, amount: FORTUNE_AMOUNTS.TAX_REFUND, reason: 'TAX_REFUND' });
      return finishLanding(s);
    case 'BONUS_SALARY':
      paySalary(s, player);
      return finishLanding(s);
    case 'DONATION': {
      charge(s, player, FORTUNE_AMOUNTS.DONATION, null, (paid) => emit(s, { type: 'CASH', playerId: player.id, amount: -paid, reason: 'DONATION' }));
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
      const tiles = sideCountries(s, player.id).filter((i) => s.properties[i].level < ECONOMY.maxBuyLevel);
      if (tiles.length === 0) return finishLanding(s);
      s.pending = { type: 'FREE_UPGRADE', playerId: player.id, tiles };
      return;
    }
    case 'TRADE_DEAL': {
      const tiles = dealTiles(s, player);
      if (tiles.length === 0) return finishLanding(s);
      s.pending = { type: 'DEAL', playerId: player.id, tiles };
      return;
    }
    case 'TYPHOON': {
      const tiles = ownedTilesOfRivals(s, player).filter((i) => {
        const prop = s.properties[i];
        return isCountry(propertyTile(i)) && prop.level > 0 && prop.level < ECONOMY.landmarkLevel;
      });
      if (tiles.length === 0) return finishLanding(s);
      s.pending = { type: 'TYPHOON', playerId: player.id, tiles };
      return;
    }
    case 'BIRTHDAY':
      for (const other of s.players) {
        if (other.bankrupt || allied(s, other.id, player.id)) continue;
        charge(s, other, FORTUNE_AMOUNTS.BIRTHDAY, player, (amount, covered) => emit(s, { type: 'GIFT', playerId: player.id, fromId: other.id, amount, ...(covered && { covered }) }));
        if (s.winner) return;
      }
      return finishLanding(s);
    case 'TAILWIND':
      moveBy(s, player, FORTUNE_AMOUNTS.TAILWIND);
      return resolveLanding(s);
    case 'HOMEWARD':
      moveTo(s, player, CORNER.START, 'card', true);
      return resolveLanding(s);
    case 'INSURANCE':
      player.insurance += 1;
      emit(s, { type: 'INSURANCE_GAINED', playerId: player.id, insurance: player.insurance });
      return finishLanding(s);
    case 'STREET_FESTIVAL': {
      const tiles = sideCountries(s, player.id).filter((i) => s.properties[i].festival < ECONOMY.festivalMaxStacks);
      if (tiles.length === 0) return finishLanding(s);
      s.pending = { type: 'FESTIVAL', playerId: player.id, tiles };
      return;
    }
  }
}

const ownedTilesOfRivals = (s: GameState, player: Player): number[] =>
  Object.keys(s.properties)
    .map(Number)
    .filter((i) => !allied(s, s.properties[i].owner, player.id))
    .sort((a, b) => a - b);

/** Rival countries (below Landmark) in a colour group the player's side already has a foot in, that they can afford. */
function dealTiles(s: GameState, player: Player): number[] {
  const myGroups = new Set(sideCountries(s, player.id).map((i) => (propertyTile(i) as CountryTile).group));
  return ownedTilesOfRivals(s, player).filter((i) => {
    const tile = propertyTile(i);
    return isCountry(tile) && myGroups.has(tile.group) && s.properties[i].level < ECONOMY.landmarkLevel && investedValue(s, i) <= player.cash;
  });
}

function tradeDeal(s: GameState, player: Player, index: number): void {
  const prop = s.properties[index];
  const owner = playerById(s, prop.owner);
  if (owner.shields > 0) {
    owner.shields -= 1;
    emit(s, { type: 'TAKEOVER_BLOCKED', playerId: player.id, ownerId: owner.id, tile: index });
    return finishLanding(s);
  }
  const cost = investedValue(s, index);
  player.cash -= cost;
  owner.cash += cost;
  prop.owner = player.id;
  emit(s, { type: 'DEAL', playerId: player.id, fromId: owner.id, tile: index, cost });
  if (!checkOwnershipWin(s, player)) finishLanding(s);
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
  const salary = paySalary(s, player);
  if (lucky(s, player, 'ROYAL_PAYDAY')) {
    player.cash += salary;
    emit(s, { type: 'LUCK', playerId: player.id, luck: 'ROYAL_PAYDAY', amount: salary });
  }
  if (hasSkill(s, player, 'HOMECOMING')) {
    player.cash += SKILLS.homecomingBonus;
    emit(s, { type: 'SKILL', playerId: player.id, skill: 'HOMECOMING', amount: SKILLS.homecomingBonus });
  }
}

function paySalary(s: GameState, player: Player): number {
  const amount = ECONOMY.salary * (worldEvent(s, 'GOLD_RUSH') ? WORLD.goldRushSalary : 1);
  player.cash += amount;
  emit(s, { type: 'SALARY', playerId: player.id, amount });
  return amount;
}

function strand(s: GameState, player: Player): void {
  player.strandedTurns = hasSkill(s, player, 'ICEBREAKER') ? SKILLS.icebreakerTurns : 3;
  s.turn.extraRoll = false;
  emit(s, { type: 'STRANDED', playerId: player.id, turns: player.strandedTurns });
}

/** Takes money from a player: their partner may help once, then property is sold. `settled` tells what changed hands, before anyone goes bankrupt over it. */
function charge(s: GameState, payer: Player, amount: number, creditor: Player | null, settled: (paid: number, covered: number) => void): void {
  if (payer.cash < amount) throwLifeline(s, payer, amount);
  // Nothing they own could pay for this: whoever they owe gets their places as they stand, instead of half the price.
  const hopeless = creditor !== null && payer.cash + saleValue(s, payer) < amount;
  if (payer.cash < amount && !hopeless) liquidate(s, payer, amount);
  const own = Math.min(payer.cash, amount);
  payer.cash -= own;
  // A player is always paid in full: the bank adds what the debtor hasn't got.
  if (creditor) creditor.cash += amount;
  settled(creditor ? amount : own, creditor ? amount - own : 0);
  if (own === amount) return;
  if (creditor) inherit(s, payer, creditor);
  declareBankrupt(s, payer, creditor);
  if (creditor && !s.winner) checkOwnershipWin(s, creditor);
}

/** What selling everything would raise. */
const saleValue = (s: GameState, player: Player): number =>
  ownedTiles(s, player.id).reduce((sum, i) => sum + round10(investedValue(s, i) * ECONOMY.sellRate), 0);

function inherit(s: GameState, from: Player, heir: Player): void {
  const tiles = ownedTiles(s, from.id);
  if (tiles.length === 0) return;
  for (const i of tiles) s.properties[i].owner = heir.id;
  emit(s, { type: 'INHERITED', playerId: heir.id, fromId: from.id, tiles });
}

/** 2v2: once a match, a partner who can afford it pays what this player is short. */
function throwLifeline(s: GameState, player: Player, amount: number): void {
  const partner = partnerOf(s, player.id);
  const short = amount - player.cash;
  if (!partner || partner.bankrupt || player.lifelineUsed || partner.cash < short) return;
  player.lifelineUsed = true;
  partner.cash -= short;
  player.cash += short;
  emit(s, { type: 'LIFELINE', playerId: player.id, partnerId: partner.id, amount: short });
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
  if (alive.every((p) => allied(s, p.id, alive[0].id))) setWinner(s, alive[0].id, 'LAST_STANDING');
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
    .map((p, seat) => ({ p, seat, side: sideWorth(s, p.id), worth: netWorth(s, p) }))
    .sort((a, b) => b.side - a.side || b.worth - a.worth || b.p.cash - a.p.cash || a.seat - b.seat);
  setWinner(s, ranked[0].p.id, 'RICHEST');
}

function setWinner(s: GameState, playerId: PlayerId, reason: WinReason): void {
  const { team } = playerById(s, playerId);
  s.winner = team === undefined ? { playerId, reason } : { playerId, reason, team };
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

const dieOf = (s: GameState, player: Player): DieRules => DICE[gearOf(s, player).die ?? 'ivory'];

/** Whether the luck on this player's card strikes now. Rolls no dice for players without that card. */
function lucky(s: GameState, player: Player, luck: CardLuckId): boolean {
  const { grade, level } = gearOf(s, player);
  const character = characterOf(player);
  return !!grade && LUCK_OF[character].luck === luck && random(s) < luckChance(character, grade, level);
}

const rollDie = (s: GameState): number => 1 + Math.floor(random(s) * 6);

/** Rolls two dice; an aimed roll that misses its parity re-rolls once with chance `reroll`. */
function rollDice(s: GameState, aim: Parity | undefined, reroll: number): Roll {
  let dice: [number, number] = [rollDie(s), rollDie(s)];
  const matches = (d: [number, number]) => ((d[0] + d[1]) % 2 === 0 ? 'even' : 'odd') === aim;
  if (aim && !matches(dice) && random(s) < reroll) dice = [rollDie(s), rollDie(s)];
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
