import { expect, it, vi } from 'vitest';

vi.stubGlobal('__MODEL_SIZES__', {});
vi.stubGlobal('matchMedia', () => ({ matches: false }));
const { advance, pace } = await import('../src/view/voyage');

/** Runs the bar at 60 frames a second and returns every position it showed. */
function trip(arrived: (ms: number) => number, least: number, ms: number): number[] {
  const seen = [0];
  for (let t = 16; t <= ms; t += 16) seen.push(advance(seen[seen.length - 1], arrived(t), t, least, 16));
  return seen;
}

it('fills step by step, over the full time, when everything was already downloaded', () => {
  const bar = trip(() => 1, 3600, 3700);
  expect(bar[Math.round(360 / 16)]).toBeLessThan(0.15);
  expect(bar[Math.round(1800 / 16)]).toBeGreaterThan(0.4);
  expect(bar[Math.round(1800 / 16)]).toBeLessThan(0.6);
  expect(bar[Math.round(3500 / 16)]).toBeLessThan(1);
  expect(bar[bar.length - 1]).toBe(1);
  bar.reduce((a, b) => (expect(b).toBeGreaterThanOrEqual(a), expect(b - a).toBeLessThan(0.02), b));
});

it('follows a slow download, and catches up smoothly when a lot arrives at once', () => {
  const bar = trip((t) => (t < 8000 ? 0.3 : 1), 3600, 9000);
  expect(bar[Math.round(7900 / 16)]).toBeCloseTo(0.3);
  expect(Math.max(...bar.slice(1).map((b, i) => b - bar[i]))).toBeLessThan(0.03);
  expect(bar[bar.length - 1]).toBe(1);
});

it('never lets the pace run backwards', () => {
  for (let t = 0; t < 1; t += 0.01) expect(pace(t + 0.01)).toBeGreaterThan(pace(t));
});
