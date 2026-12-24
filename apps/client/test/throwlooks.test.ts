import { DIE_IDS } from '@dicenasty/engine';
import { describe, expect, it } from 'vitest';
import { LOOKS } from '../src/three/throwlooks';

describe('the look of a throw', () => {
  const looks = DIE_IDS.map((id) => LOOKS[id]);
  const amount = (list: { count: number }[]) => list.reduce((sum, f) => sum + f.count, 0);
  const grows = (of: (l: (typeof looks)[number]) => number) => looks.every((l, i) => !i || of(l) > of(looks[i - 1]));

  it('gets grander with every dearer die', () => {
    expect(looks.map((l) => l.tier)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(grows((l) => l.trail.width)).toBe(true);
    expect(grows((l) => l.trail.linger)).toBe(true);
    expect(grows((l) => l.wave.far)).toBe(true);
    expect(grows((l) => l.shed.reduce((sum, s) => sum + s.rate, 0))).toBe(true);
    expect(grows((l) => amount(l.finale))).toBe(true);
    expect(grows((l) => l.hold)).toBe(true);
  });

  it('gives no two dice the same wave', () => {
    expect(new Set(looks.map((l) => l.wave.colours.join())).size).toBe(looks.length);
  });
});
