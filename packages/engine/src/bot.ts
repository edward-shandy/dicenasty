import { isProperty, propertyTile, tileAt } from './data/board.js';
import { currentPlayer } from './engine.js';
import { buyOptions, ownershipWin, rentFor, upgradeOptions } from './rules.js';
import type { Action, BuildOption, GameState } from './types.js';

/** Cash a bot tries to keep after spending, so one bad rent doesn't bankrupt it. */
export const BOT_RESERVE = 4_000;

const bestAffordable = (options: BuildOption[], cash: number): BuildOption | undefined =>
  [...options].reverse().find((o) => cash - o.cost >= BOT_RESERVE);

/** A simple greedy policy: buy and build high while keeping a cash reserve. */
export function botAction(state: GameState): Action {
  const p = state.pending;
  if (!p) throw new Error('Game is over');
  const me = currentPlayer(state);
  const playerId = p.playerId;
  const pass: Action = { type: 'PASS', playerId };

  switch (p.type) {
    case 'ROLL':
      return { type: 'ROLL', playerId };
    case 'STRANDED':
      return p.canPayBail && me.cash - p.bail >= BOT_RESERVE * 2 ? { type: 'PAY_BAIL', playerId } : { type: 'ROLL', playerId };
    case 'JET': {
      const target = p.tiles
        .map((i) => tileAt(i))
        .filter(isProperty)
        .map((tile) => {
          const prop = state.properties[tile.index];
          if (!prop) return { tile: tile.index, score: bestAffordable(buyOptions(tile, me), me.cash)?.cost ?? 0 };
          if (prop.owner === me.id) return { tile: tile.index, score: bestAffordable(upgradeOptions(state, tile.index, me), me.cash)?.cost ?? 0 };
          return { tile: tile.index, score: 0 };
        })
        .filter((t) => t.score > 0)
        .sort((a, b) => b.score - a.score)[0];
      return target ? { type: 'PICK_TILE', playerId, tile: target.tile } : { type: 'ROLL', playerId };
    }
    case 'BUY': {
      const option = bestAffordable(p.options, me.cash);
      const wins = ownershipWin({ ...state, properties: { ...state.properties, [p.tile]: { owner: me.id, level: 0, festival: 0 } } }, me.id);
      if (!option && wins) return { type: 'BUY', playerId, level: p.options[0].level };
      return option ? { type: 'BUY', playerId, level: option.level } : pass;
    }
    case 'UPGRADE': {
      const option = bestAffordable(p.options, me.cash);
      return option ? { type: 'BUILD', playerId, level: option.level } : pass;
    }
    case 'TAKEOVER': {
      const wins = ownershipWin({ ...state, properties: { ...state.properties, [p.tile]: { ...state.properties[p.tile], owner: me.id } } }, me.id);
      return wins || me.cash - p.cost >= BOT_RESERVE ? { type: 'TAKEOVER', playerId } : pass;
    }
    case 'FESTIVAL': {
      const tile = [...p.tiles].sort((a, b) => rentFor(state, b) - rentFor(state, a))[0];
      return { type: 'PICK_TILE', playerId, tile };
    }
    case 'FREE_UPGRADE': {
      const tile = [...p.tiles].sort((a, b) => propertyTile(b).price - propertyTile(a).price)[0];
      return { type: 'PICK_TILE', playerId, tile };
    }
  }
}
