import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { faceTurn, findTumble, finish } from '../src/three/tumble';

const SIZE = 0.62;
const FACES = [new Vector3(1, 0, 0), new Vector3(-1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, -1, 0), new Vector3(0, 0, 1), new Vector3(0, 0, -1)];

/** The same throws on every run. */
function seeded(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}
const throws = Array.from({ length: 40 }, (_, i) => finish(findTumble(SIZE, seeded(i + 1))));

describe('a throw of the dice', () => {
  it('comes to rest quickly, flat on the table, side by side', () => {
    for (const t of throws) {
      expect(t.duration).toBeGreaterThan(0.7);
      expect(t.duration).toBeLessThan(2.1);
      const [a, b] = t.rest;
      expect(a.position.y).toBeCloseTo(SIZE / 2);
      expect(a.position.distanceTo(b.position)).toBeGreaterThan(SIZE);
      expect(a.position.distanceTo(b.position)).toBeLessThan(SIZE * 4);
      expect(a.position.clone().add(b.position).setY(0).length()).toBeLessThan(1e-6);
      for (const { turn } of t.rest) expect(Math.max(...FACES.map((n) => n.clone().applyQuaternion(turn).y))).toBeCloseTo(1, 5);
    }
  });

  it('can show any number without changing how the die lies', () => {
    for (const t of throws.slice(0, 10))
      for (const { turn } of t.rest)
        for (const face of FACES) {
          const shown = turn.clone().multiply(faceTurn(turn, face));
          expect(face.clone().applyQuaternion(shown).y).toBeCloseTo(1, 5);
          // Every other face still points where a face of the resting cube pointed.
          for (const n of FACES) expect(Math.max(...FACES.map((m) => m.clone().applyQuaternion(turn).dot(n.clone().applyQuaternion(shown))))).toBeCloseTo(1, 5);
        }
  });

  it('moves without jumps, never sinks into the table and never lets the dice pass through each other', () => {
    const [p, q, last, lastQ, other, spare] = [new Vector3(), new Quaternion(), new Vector3(), new Quaternion(), new Vector3(), new Quaternion()];
    for (const t of throws)
      for (const i of [0, 1]) {
        t.pose(i, 0, last, lastQ);
        for (let s = 1 / 120; s <= t.duration + 0.05; s += 1 / 120) {
          t.pose(i, s, p, q);
          expect(p.distanceTo(last)).toBeLessThan(0.16);
          expect(q.angleTo(lastQ)).toBeLessThan(0.45);
          expect(p.y).toBeGreaterThan(SIZE * 0.46);
          t.pose(1 - i, s, other, spare);
          expect(p.distanceTo(other)).toBeGreaterThan(SIZE * 0.9);
          last.copy(p);
          lastQ.copy(q);
        }
      }
  });

  it('reports knocks in order, harder at first', () => {
    for (const t of throws) {
      expect(t.hits.length).toBeGreaterThan(3);
      expect(t.hits.every((h, i) => !i || h.at >= t.hits[i - 1].at)).toBe(true);
      expect(Math.max(...t.hits.slice(0, 4).map((h) => h.power))).toBeGreaterThan(t.hits.at(-1)!.power);
    }
  });
});
