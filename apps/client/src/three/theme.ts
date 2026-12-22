/** The five worlds a match can take place in. Each has a main island and two islets in `public/models/world`. */
export const THEMES = ['nusantara', 'sakura', 'mediterranean', 'alpine', 'volcano'] as const;
export type Theme = (typeof THEMES)[number];

/** The match seed picks the world, so every player in an online room sails the same sea without the server knowing about it. */
export const themeFor = (seed: number): Theme => THEMES[Math.abs(Math.trunc(seed)) % THEMES.length];
