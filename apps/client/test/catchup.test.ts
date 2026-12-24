import { describe, expect, it } from 'vitest';
import { oldNews } from '../src/net/catchup';
import type { StateMessage } from '../src/net/online';

const at = (receivedAt: number, sync = false) => ({ receivedAt, sync }) as StateMessage;

describe('catching up online', () => {
  it('always shows the newest move', () => {
    expect(oldNews(at(0), [], 60_000)).toBe(false);
  });
  it('shows every move while the table is followed', () => {
    expect(oldNews(at(1_000), [at(4_000)], 4_000)).toBe(false);
  });
  it('skips what came in one delivery after a stall, down to the last', () => {
    const burst = [at(9_000), at(9_010), at(9_020)];
    expect(burst.map((m, i) => oldNews(m, burst.slice(i + 1), 9_030))).toEqual([true, true, false]);
  });
  it('skips when this phone trails too far behind', () => {
    expect(oldNews(at(1_000), [at(4_000)], 4_500)).toBe(true);
  });
  it('drops everything before a fresh start', () => {
    expect(oldNews(at(1_000), [at(3_000, true)], 3_000)).toBe(true);
  });
});
