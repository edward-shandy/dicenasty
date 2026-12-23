import type { CountryTile, GroupId, PropertyTile, Tile, WonderTile } from '../types.js';

export const TILE_COUNT = 32;
export const SIDE_LENGTH = 8;

export const CORNER = {
  START: 0,
  ISLAND: 8,
  FESTIVAL: 16,
  JET: 24,
} as const;

const country = (index: number, id: string, name: string, group: GroupId, price: number, flag: string): CountryTile => ({
  index,
  kind: 'country',
  id,
  name,
  group,
  price,
  flag,
});

const wonder = (index: number, id: string, name: string, price: number): WonderTile => ({
  index,
  kind: 'wonder',
  id,
  name,
  price,
});

export const BOARD: readonly Tile[] = [
  { index: 0, kind: 'start', name: 'START' },
  country(1, 'vietnam', 'Vietnam', 1, 1_000, 'vn'),
  country(2, 'philippines', 'Philippines', 1, 1_100, 'ph'),
  { index: 3, kind: 'fortune', name: 'Fortune Card' },
  country(4, 'india', 'India', 2, 1_400, 'in'),
  wonder(5, 'pyramids', 'Pyramids of Giza', 3_000),
  country(6, 'turkey', 'Turkey', 2, 1_500, 'tr'),
  country(7, 'mexico', 'Mexico', 2, 1_600, 'mx'),

  { index: 8, kind: 'island', name: 'Stranded Island' },
  country(9, 'brazil', 'Brazil', 3, 1_800, 'br'),
  country(10, 'argentina', 'Argentina', 3, 1_900, 'ar'),
  { index: 11, kind: 'fortune', name: 'Fortune Card' },
  wonder(12, 'machu-picchu', 'Machu Picchu', 3_000),
  country(13, 'south-africa', 'South Africa', 4, 2_200, 'za'),
  country(14, 'spain', 'Spain', 4, 2_300, 'es'),
  country(15, 'italy', 'Italy', 4, 2_400, 'it'),

  { index: 16, kind: 'festival', name: 'Grand Festival' },
  country(17, 'netherlands', 'Netherlands', 5, 2_600, 'nl'),
  country(18, 'switzerland', 'Switzerland', 5, 2_800, 'ch'),
  { index: 19, kind: 'fortune', name: 'Fortune Card' },
  wonder(20, 'great-wall', 'Great Wall', 3_000),
  country(21, 'germany', 'Germany', 6, 3_000, 'de'),
  country(22, 'france', 'France', 6, 3_100, 'fr'),
  country(23, 'united-kingdom', 'United Kingdom', 6, 3_200, 'gb'),

  { index: 24, kind: 'jet', name: 'Jet Travel' },
  country(25, 'south-korea', 'South Korea', 7, 3_400, 'kr'),
  country(26, 'japan', 'Japan', 7, 3_600, 'jp'),
  wonder(27, 'moai', 'Moai Statues', 3_000),
  { index: 28, kind: 'tax', name: 'Tax' },
  country(29, 'australia', 'Australia', 8, 3_800, 'au'),
  country(30, 'united-states', 'United States', 8, 4_000, 'us'),
  country(31, 'indonesia', 'Indonesia', 8, 4_400, 'id'),
];

export const isProperty = (tile: Tile): tile is PropertyTile => tile.kind === 'country' || tile.kind === 'wonder';

export const isCountry = (tile: Tile): tile is CountryTile => tile.kind === 'country';

export const COUNTRY_TILES: readonly CountryTile[] = BOARD.filter(isCountry);

export const WONDER_TILES: readonly number[] = BOARD.filter((t) => t.kind === 'wonder').map((t) => t.index);

export const GROUPS: Readonly<Record<GroupId, readonly number[]>> = COUNTRY_TILES.reduce(
  (acc, t) => {
    (acc[t.group] ??= []).push(t.index);
    return acc;
  },
  {} as Record<GroupId, number[]>,
);

/** The countries on each side of the board: the ones a Side Sweep needs. */
export const SIDES: readonly (readonly number[])[] = [0, 1, 2, 3].map((side) =>
  BOARD.filter((t) => Math.floor(t.index / SIDE_LENGTH) === side && isCountry(t)).map((t) => t.index),
);

export function tileAt(index: number): Tile {
  const tile = BOARD[index];
  if (!tile) throw new RangeError(`No tile at index ${index}`);
  return tile;
}

export function propertyTile(index: number): PropertyTile {
  const tile = tileAt(index);
  if (!isProperty(tile)) throw new RangeError(`Tile ${index} (${tile.name}) is not a property`);
  return tile;
}
