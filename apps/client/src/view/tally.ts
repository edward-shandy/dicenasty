import type { GameEvent, GameState, PlayerId } from '@dicenasty/engine';
import { money, tileName } from '../format';
import { say } from '../i18n';

interface Score {
  rent: number;
  built: number;
  takeovers: number;
  laps: number;
}

export interface Award {
  /** Its painted icon in ART. */
  art: 'landlord' | 'bill' | 'raider' | 'builder' | 'traveller';
  title: string;
  playerId: PlayerId;
  value: string;
}

/** What everyone did during the match, collected from its events for the results screen. */
export class Tally {
  private readonly scores = new Map<PlayerId, Score>();
  private bill: { playerId: PlayerId; tile: number; amount: number } | null = null;
  private readonly outIn = new Map<PlayerId, number>();
  /** False when part of the match was missed: joined late, or the connection dropped. Nobody gets a prize by half a count. */
  complete = true;

  private of(id: PlayerId): Score {
    let s = this.scores.get(id);
    if (!s) this.scores.set(id, (s = { rent: 0, built: 0, takeovers: 0, laps: 0 }));
    return s;
  }

  add(e: GameEvent, round: number): void {
    switch (e.type) {
      case 'RENT_PAID':
        this.of(e.ownerId).rent += e.amount;
        if (e.amount > (this.bill?.amount ?? 0)) this.bill = { playerId: e.playerId, tile: e.tile, amount: e.amount };
        return;
      case 'BOUGHT':
      case 'BUILT':
        this.of(e.playerId).built += e.cost;
        return;
      case 'TAKEOVER':
        this.of(e.playerId).takeovers++;
        return;
      case 'SALARY':
        this.of(e.playerId).laps++;
        return;
      case 'BANKRUPT':
        this.outIn.set(e.playerId, round);
    }
  }

  /** The round a player went bankrupt in, if this screen saw it. */
  outRound(id: PlayerId): number | undefined {
    return this.outIn.get(id);
  }

  /** The match's best three feats. */
  awards(state: GameState): Award[] {
    if (!this.complete) return [];
    const best = (key: keyof Score): [PlayerId, number] =>
      state.players.map((p): [PlayerId, number] => [p.id, this.scores.get(p.id)?.[key] ?? 0]).reduce((a, b) => (b[1] > a[1] ? b : a));
    const [landlord, rent] = best('rent');
    const [raider, takeovers] = best('takeovers');
    const [builder, built] = best('built');
    const [traveller, laps] = best('laps');
    const all: (Award | false | null)[] = [
      rent > 0 && { art: 'landlord', title: say('Top landlord'), playerId: landlord, value: say`${money(rent)} in rent` },
      this.bill && { art: 'bill', title: say('Biggest bill'), playerId: this.bill.playerId, value: say`${money(this.bill.amount)} in ${tileName(this.bill.tile)}` },
      takeovers > 0 && { art: 'raider', title: say('Raider'), playerId: raider, value: takeovers > 1 ? say`${takeovers} takeovers` : say`${takeovers} takeover` },
      built > 0 && { art: 'builder', title: say('Master builder'), playerId: builder, value: say`${money(built)} invested` },
      laps > 0 && { art: 'traveller', title: say('Globetrotter'), playerId: traveller, value: laps > 1 ? say`${laps} laps` : say`${laps} lap` },
    ];
    return all.filter((a): a is Award => !!a).slice(0, 3);
  }
}
