import { BUILDINGS, WONDERS, preloadKit } from './kit';
import type { Theme } from './theme';
import { expectWorld, loadHeights, loadModel } from './world';

export interface MatchDownloads {
  /** The shape of the land, a few KB: the sea can't be drawn without it. */
  land: Promise<unknown>;
  /** What the opening shot shows: the board, its Wonders and the main island. */
  first: Promise<unknown>;
  /** Everything else. It joins the match when it gets there. */
  rest: Promise<unknown>;
}

/**
 * Downloads a match's models in order of importance, so the last ones don't slow down the first.
 * Safe to call again: files that are here or on their way aren't asked for twice.
 * Without a theme (an online lobby) it fetches what every world shares.
 */
export function loadMatch(theme: Theme | null): MatchDownloads {
  const islets = theme ? ([`${theme}_a`, `${theme}_b`] as const) : [];
  const islands = theme ? [theme, ...islets] : [];
  if (theme) expectWorld(theme);
  const land = Promise.all(islands.map(loadHeights));
  const first = Promise.all([loadModel('frame'), theme && loadModel(theme), preloadKit(WONDERS)]);
  const rest = first.then(() =>
    Promise.all([preloadKit(BUILDINGS), ...islets.map(loadModel), ...(['cruise', 'yacht', 'cloud', 'balloon', 'gull', 'dolphin', 'plane', 'gondola'] as const).map(loadModel)]),
  );
  return { land, first, rest };
}
