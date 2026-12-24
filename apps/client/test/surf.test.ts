import { describe, expect, it } from 'vitest';
import { FINE, LIGHT, SurfSim } from '../src/three/surf-sim';
import type { SeaBed } from '../src/three/surf-sim';

const calm: SeaBed = {
  gravity: 0.9,
  depth: () => 0.5,
  swell: () => ({ amp: 0, phase: 0, dx: 1, dz: 0 }),
  omega: 1.35,
  half: 5.81,
  round: 0.86,
};

/** Runs for some seconds and returns the highest water seen at a point, and when. */
function watch(sim: SurfSim, seconds: number, x: number, z: number): { high: number; when: number } {
  let high = 0;
  let when = 0;
  for (let t = 0; t < seconds; t += sim.dt) {
    sim.step();
    const h = sim.height(x, z);
    if (h > high) (high = h), (when = sim.time);
  }
  return { high, when };
}

describe.each([['fine', FINE], ['light', LIGHT]] as const)('waves against the board, %s', (_, detail) => {
  it('leaves a calm sea calm', () => {
    const sim = new SurfSim(calm, detail);
    expect(watch(sim, 5, 0, 6).high).toBe(0);
    expect(Math.max(...sim.wall.top)).toBe(0);
  });

  it('travels at the speed of a shallow-water wave', () => {
    const run = (z: number) => {
      const sim = new SurfSim(calm, detail);
      sim.send(0, 5.81, 0, -1, 0.05, 6);
      return watch(sim, 7, 0, z).when;
    };
    const speed = 1.5 / (run(6.9) - run(8.4));
    expect(speed).toBeGreaterThan(Math.sqrt(0.9 * 0.5) * 0.9);
    expect(speed).toBeLessThan(Math.sqrt(0.9 * 0.5) * 1.2);
  });

  it('stands up to about twice its height at the wall and leaves the far side alone', () => {
    const sim = new SurfSim(calm, detail);
    sim.send(0, 5.81, 0, -1, 0.05, 6);
    let open = 0;
    let wall = 0;
    let behind = 0;
    for (let t = 0; t < 9; t += sim.dt) {
      sim.step();
      // Before the reflection comes back past this point.
      if (sim.time < 7) open = Math.max(open, sim.height(0, 6.9));
      wall = Math.max(wall, sim.height(0, 5.9));
      behind = Math.max(behind, Math.abs(sim.height(0, -5.95)));
    }
    expect(wall / open).toBeGreaterThan(1.6);
    expect(wall / open).toBeLessThan(2.4);
    expect(behind).toBeLessThan(wall * 0.1);
  });

  it('throws water up the wall and brings it down under gravity', () => {
    const sim = new SurfSim(calm, detail);
    sim.send(0, 5.81, 0, -1, 0.15, 3);
    let top = 0;
    for (let t = 0; t < 20; t += sim.dt) {
      sim.step();
      top = Math.max(top, ...sim.wall.top);
      for (const e of sim.eta) if (!Number.isFinite(e)) throw new Error('unstable');
    }
    expect(top).toBeGreaterThan(0.25);
    expect(top).toBeLessThan(1.3);
    expect(Math.max(...sim.wall.top)).toBeLessThan(0.04);
  });
});
