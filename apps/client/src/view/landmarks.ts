/**
 * Travel-poster illustrations of each country's best-known sight, drawn as SVG so they match the game's
 * cartoon look (photos clash with it) and ship without image files. Each is a 560x220 scene; the drawings
 * live in view/art, one file per region, on a shared kit of sky, haze, water and shading helpers.
 */

import { AMERICAS } from './art/americas';
import { ASIA } from './art/asia';
import { EUROPE } from './art/europe';
import { SOUTH } from './art/south';

export interface Landmark {
  name: string;
  place: string;
  svg: string;
}

const ALL: Record<string, Landmark> = { ...EUROPE, ...ASIA, ...AMERICAS, ...SOUTH };

// Fixed order, so the home-screen postcard belts stay the same as before.
const ORDER = [
  'france', 'indonesia', 'japan', 'south-korea', 'united-kingdom', 'germany', 'netherlands', 'switzerland', 'italy', 'spain',
  'south-africa', 'brazil', 'argentina', 'mexico', 'turkey', 'india', 'philippines', 'vietnam', 'united-states', 'australia',
  'pyramids', 'machu-picchu', 'great-wall', 'moai',
];

export const LANDMARKS: Record<string, Landmark> = Object.fromEntries(ORDER.map((id) => [id, ALL[id]]));

/** A data URL for the landmark scene, or null for tiles without one. */
export function landmarkUrl(id: string): string | null {
  const l = LANDMARKS[id];
  return l ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(l.svg)}` : null;
}
