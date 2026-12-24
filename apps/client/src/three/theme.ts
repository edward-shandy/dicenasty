/** The five worlds a match can take place in. Each has a main island and two islets in `public/models/world`. */
export const THEMES = ['nusantara', 'sakura', 'mediterranean', 'alpine', 'volcano'] as const;
export type Theme = (typeof THEMES)[number];

/** The match seed picks the world, so every player in an online room sails the same sea without the server knowing about it. */
export const themeFor = (seed: number): Theme => THEMES[Math.abs(Math.trunc(seed)) % THEMES.length];

/** The time of day a match is played at. */
export const MOODS = ['day', 'sunset', 'night'] as const;
export type Mood = (typeof MOODS)[number];

/** Half the matches are by day, the rest at sunset or at night; from the seed too, but not tied to the world. */
export const moodFor = (seed: number): Mood => (['day', 'sunset', 'day', 'night'] as const)[Math.floor(Math.abs(Math.trunc(seed)) / THEMES.length) % 4];

/** The time of day at the player's own clock, for the screens before a match. */
export const moodAt = (hour: number): Mood => (hour >= 19 || hour < 5 ? 'night' : hour >= 17 || hour < 7 ? 'sunset' : 'day');
