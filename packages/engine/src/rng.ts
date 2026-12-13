/** One mulberry32 step: returns a float in [0, 1) and the next state. */
export function nextRandom(state: number): [value: number, next: number] {
  const next = (state + 0x6d2b79f5) >>> 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4_294_967_296, next];
}

/** Two dice from a given rng state, matching how the engine rolls. */
export function diceFrom(state: number): [dice: [number, number], next: number] {
  const [a, s1] = nextRandom(state);
  const [b, s2] = nextRandom(s1);
  return [[1 + Math.floor(a * 6), 1 + Math.floor(b * 6)], s2];
}
