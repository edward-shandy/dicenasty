import type { CharacterId, GameEvent, PlayerId } from '@dicenasty/engine';
import type { Emote } from '@dicenasty/room';
import { el } from './dom';
import { say } from '../i18n';

/** A small face for every mood: what someone is going through on their card, and what they say with an emote. */
export type Feeling = 'calm' | Emote;

const faces = import.meta.glob<string>('../assets/crew/faces/*.webp', { eager: true, query: '?url', import: 'default' });
export const faceUrl = (who: CharacterId, feeling: Feeling = 'calm'): string => faces[`../assets/crew/faces/${who}-${feeling}.webp`];

export const face = (who: CharacterId, feeling: Feeling = 'calm'): HTMLImageElement =>
  el('img', { src: faceUrl(who, feeling), alt: '', draggable: 'false', decoding: 'async', width: 320, height: 320 });

/** What an emote says, next to its face. */
export const EMOTE_TEXT: Record<Emote, string> = { happy: say('Nice!'), laugh: say('Hahaha!'), love: say('Thank you!'), shock: say('No way!'), sad: say('Ouch…'), angry: say('Grr!') };

/** A rent this big is a shock before it is a sorrow. */
const SHOCKING = 8_000;

/** Who is moved by an event, and how. */
export function feelings(e: GameEvent): [PlayerId, Feeling][] {
  switch (e.type) {
    case 'RENT_PAID':
      return [[e.playerId, e.amount >= SHOCKING ? 'shock' : 'sad'], [e.ownerId, e.amount >= SHOCKING ? 'laugh' : 'happy']];
    case 'TAKEOVER':
    case 'DEAL':
      return [[e.playerId, 'laugh'], [e.fromId, 'angry']];
    case 'TAKEOVER_BLOCKED':
      return [[e.playerId, 'angry'], [e.ownerId, 'laugh']];
    case 'INHERITED':
      return [[e.playerId, 'laugh'], [e.fromId, 'sad']];
    case 'DEMOLISHED':
      return [[e.playerId, 'laugh'], [e.ownerId, 'angry']];
    case 'GIFT':
      return [[e.playerId, 'love']];
    case 'LIFELINE':
      return [[e.playerId, 'love'], [e.partnerId, 'happy']];
    case 'FREE_STAY':
      return [[e.playerId, 'love'], [e.ownerId, 'happy']];
    case 'CASH':
      return [[e.playerId, e.amount < 0 ? 'sad' : 'happy']];
    case 'BOUGHT':
    case 'BUILT':
    case 'SALARY':
    case 'JET_READY':
    case 'ESCAPED':
    case 'RENT_WAIVED':
    case 'SHIELD_GAINED':
      return [[e.playerId, 'happy']];
    case 'DIE_BONUS':
      return [[e.playerId, 'happy']];
    case 'LUCK':
    case 'FESTIVAL':
      return [[e.playerId, 'laugh']];
    case 'TAX_PAID':
    case 'SOLD':
    case 'STRANDED':
    case 'STILL_STRANDED':
    case 'BANKRUPT':
      return [[e.playerId, 'sad']];
    default:
      return [];
  }
}
