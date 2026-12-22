/**
 * The picture of each country's best-known sight and of every Wonder, for the Buy popup and the home-screen postcards.
 * They are our own Blender renders (tools/blender/landmarks).
 */
export interface Landmark {
  name: string;
  place: string;
}

/** In the order of the home-screen postcard belts. */
export const LANDMARKS: Record<string, Landmark> = {
  france: { name: 'Eiffel Tower', place: 'Paris' },
  indonesia: { name: 'Monas', place: 'Jakarta' },
  japan: { name: 'Mount Fuji', place: 'Honshu' },
  'south-korea': { name: 'N Seoul Tower', place: 'Seoul' },
  'united-kingdom': { name: 'Big Ben', place: 'London' },
  germany: { name: 'Brandenburg Gate', place: 'Berlin' },
  netherlands: { name: 'Windmills & tulips', place: 'Kinderdijk' },
  switzerland: { name: 'Matterhorn', place: 'Zermatt' },
  italy: { name: 'Leaning Tower', place: 'Pisa' },
  spain: { name: 'Sagrada Família', place: 'Barcelona' },
  'south-africa': { name: 'Table Mountain', place: 'Cape Town' },
  brazil: { name: 'Christ the Redeemer', place: 'Rio de Janeiro' },
  argentina: { name: 'Iguazú Falls', place: 'Misiones' },
  mexico: { name: 'Chichén Itzá', place: 'Yucatán' },
  turkey: { name: 'Hagia Sophia', place: 'Istanbul' },
  india: { name: 'Taj Mahal', place: 'Agra' },
  philippines: { name: 'Mayon Volcano', place: 'Albay' },
  vietnam: { name: 'Hạ Long Bay', place: 'Quảng Ninh' },
  'united-states': { name: 'Golden Gate Bridge', place: 'San Francisco' },
  australia: { name: 'Sydney Opera House', place: 'Sydney' },
  pyramids: { name: 'Pyramids of Giza', place: 'Egypt' },
  'machu-picchu': { name: 'Machu Picchu', place: 'Peru' },
  'great-wall': { name: 'Great Wall', place: 'China' },
  moai: { name: 'Moai Statues', place: 'Easter Island' },
};

const files = import.meta.glob<string>(['../assets/landmarks/*.webp', '../assets/landmarks/small/*.webp'], { eager: true, query: '?url', import: 'default' });

/** The popup picture of a landmark (or the small one for the home cards), or null for tiles without one. */
export const landmarkUrl = (id: string, small = false): string | null => files[`../assets/landmarks/${small ? 'small/' : ''}${id}.webp`] ?? null;

/** Starts loading a tile's picture, so it is there when the popup opens. */
export function preloadLandmark(id: string): void {
  const url = landmarkUrl(id);
  if (url) new Image().src = url;
}
