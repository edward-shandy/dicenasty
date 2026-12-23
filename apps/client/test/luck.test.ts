import { LUCK_OF } from '@dicenasty/engine';
import type { GameEvent, LuckId } from '@dicenasty/engine';
import { describe as group, expect, it } from 'vitest';
import { luckEffect } from '../src/format';

const strike = (luck: LuckId, amount = 1_450) => ({ type: 'LUCK', playerId: 'p1', luck, amount }) as Extract<GameEvent, { type: 'LUCK' }>;

group('luck on the ribbon', () => {
  it('says something for every kind', () => {
    for (const { luck } of Object.values(LUCK_OF)) expect(luckEffect(strike(luck)), luck).toBeTruthy();
    expect(luckEffect(strike('DIE'))).toBeTruthy();
  });

  it('names the money that was won or saved', () => {
    expect(luckEffect(strike('PETAL_GUARD'))).toContain('saved $1,450');
    expect(luckEffect(strike('LUCKY_PAW'))).toContain('+$1,450');
  });
});
