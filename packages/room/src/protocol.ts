import type { Action, Gear, GameState, PlayerId, TokenId } from '@dicenasty/engine';
import type { Reward } from './profile.js';

/** Room codes are four letters without look-alikes (no I, O, L), so they are easy to read out loud. */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ';
export const CODE_PATTERN = /^[A-HJKMNP-Z]{4}$/;
export const CID_PATTERN = /^[\w-]{8,64}$/;
export const NAME_MAX = 12;

/** WebSocket close codes the client reacts to. */
export const CLOSE_NOT_FOUND = 4404;
export const CLOSE_REPLACED = 4001;

export const SEAT_IDS: PlayerId[] = ['p1', 'p2', 'p3', 'p4'];
export const SEAT_TOKENS: TokenId[] = ['corgi', 'cat', 'penguin', 'turtle'];

/** Who plays which explorer when some ask for one: the first to ask gets it, everyone else keeps their seat's own where that is still free. */
export function dealTokens(wishes: readonly (TokenId | undefined)[]): TokenId[] {
  const free = new Set(SEAT_TOKENS);
  const take = (t: TokenId | undefined) => (t && free.delete(t) ? t : undefined);
  const wished = wishes.map(take);
  const settled = wished.map((t, i) => t ?? take(SEAT_TOKENS[i]));
  return settled.map((t) => t ?? take([...free][0])!);
}

export const TOKEN_NAME: Record<TokenId, string> = { corgi: 'Corgi', cat: 'Cat', penguin: 'Penguin', turtle: 'Turtle' };

/** The faces a player can pull at the others; the client has a picture and a few words for each. */
export const EMOTES = ['happy', 'laugh', 'love', 'shock', 'sad', 'angry'] as const;
export type Emote = (typeof EMOTES)[number];

/** Once somebody wants a rematch, how long the others have to answer before it starts anyway. */
export const REMATCH_MS = 20_000;

export type Phase = 'lobby' | 'playing' | 'over';
export type SeatKind = 'human' | 'bot' | 'open';

export interface SeatView {
  id: PlayerId;
  token: TokenId;
  name: string;
  kind: SeatKind;
  connected: boolean;
  /** The server plays this person's turns, because they asked or because they stopped answering. */
  auto: boolean;
  /** The card and die they bring to the next match; missing for the plain explorer and die. */
  gear?: Gear;
  /** After a match: they want to play again. */
  again: boolean;
  /** Their number in the voice chat, or null while they are not in it. Every time they join is a new number. */
  voice: number | null;
  /** In the voice chat, but nobody hears them: muted, or without a microphone. */
  muted: boolean;
}

export interface RoomView {
  code: string;
  phase: Phase;
  /** How many seats the next game uses; open ones become bots. */
  seatCount: number;
  host: PlayerId | null;
  /** 2v2: seats 1 and 3 against 2 and 4. */
  teams: boolean;
  /** No abilities: skills, cards and dice do nothing. */
  classic: boolean;
  seats: SeatView[];
}

/** Sent as bare text beside the JSON messages: the server's edge answers PING with PONG without waking the room. */
export const PING = 'ping';
export const PONG = 'pong';

/** The largest voice-chat signal the server passes on; an audio offer is a few kilobytes. */
export const MAX_SIGNAL = 16_000;

export type ClientMessage =
  | { t: 'rename'; name: string }
  | { t: 'seats'; count: number }
  /** Everyone for themselves, or 2v2. */
  | { t: 'teams'; on: boolean }
  /** Classic: every ability off. */
  | { t: 'classic'; on: boolean }
  /** The recovery code of this player's profile, for their gear and coins. The server never passes it on. */
  | { t: 'profile'; code: string }
  /** Moves you to another seat: an open one, or, for the host, any seat, trading places with whoever sits there. */
  | { t: 'sit'; seat: PlayerId }
  | { t: 'start' }
  | { t: 'action'; action: Action }
  /** Hands your turns to the server, or takes them back. */
  | { t: 'auto'; on: boolean }
  /** After a match: ready for another one in the same seats, or not after all. */
  | { t: 'rematch'; on?: boolean }
  /** After a match, host only: everyone goes back to the lobby to change seats, players or mode. */
  | { t: 'lobby' }
  | { t: 'emote'; emote: Emote }
  /** Joins or leaves the voice chat. The people in it connect to each other directly. */
  | { t: 'voice'; on: boolean; muted?: boolean }
  /** In the voice chat: the microphone went off, or on again. */
  | { t: 'mute'; on: boolean }
  /** A voice-chat signal (an offer, an answer or a network address) for one other person in it, by voice number. */
  | { t: 'rtc'; to: number; data: unknown };

export type ServerMessage =
  /** Sent once per connection: the seat this client plays, or null when watching. */
  | { t: 'welcome'; you: PlayerId | null }
  | { t: 'room'; room: RoomView }
  /**
   * A new game state. `sync` means "jump straight here" (join, reconnect) instead of animating its events;
   * `msLeft` is how long the pending human decision has before the server plays it, or null for none.
   */
  | { t: 'state'; state: GameState; version: number; msLeft: number | null; sync: boolean }
  | { t: 'emote'; from: PlayerId; emote: Emote }
  /** A voice-chat signal from another person, passed on untouched. */
  | { t: 'rtc'; from: number; data: unknown }
  /** What the match that just ended paid this player. */
  | { t: 'reward'; reward: Reward }
  | { t: 'error'; message: string };
