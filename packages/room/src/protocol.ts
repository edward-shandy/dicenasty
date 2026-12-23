import type { Action, GameState, PlayerId, TokenId } from '@dicenasty/engine';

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
export const TOKEN_NAME: Record<TokenId, string> = { corgi: 'Corgi', cat: 'Cat', penguin: 'Penguin', turtle: 'Turtle' };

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
}

export interface RoomView {
  code: string;
  phase: Phase;
  /** How many seats the next game uses; open ones become bots. */
  seatCount: number;
  host: PlayerId | null;
  /** 2v2: seats 1 and 3 against 2 and 4. */
  teams: boolean;
  seats: SeatView[];
}

/** Sent as bare text beside the JSON messages: the server's edge answers PING with PONG without waking the room. */
export const PING = 'ping';
export const PONG = 'pong';

export type ClientMessage =
  | { t: 'rename'; name: string }
  | { t: 'seats'; count: number }
  /** Everyone for themselves, or 2v2. */
  | { t: 'teams'; on: boolean }
  /** Moves you to another seat: an open one, or, for the host, any seat, trading places with whoever sits there. */
  | { t: 'sit'; seat: PlayerId }
  | { t: 'start' }
  | { t: 'action'; action: Action }
  /** Hands your turns to the server, or takes them back. */
  | { t: 'auto'; on: boolean }
  | { t: 'rematch' };

export type ServerMessage =
  /** Sent once per connection: the seat this client plays, or null when watching. */
  | { t: 'welcome'; you: PlayerId | null }
  | { t: 'room'; room: RoomView }
  /**
   * A new game state. `sync` means "jump straight here" (join, reconnect) instead of animating its events;
   * `msLeft` is how long the pending human decision has before the server plays it, or null for none.
   */
  | { t: 'state'; state: GameState; version: number; msLeft: number | null; sync: boolean }
  | { t: 'error'; message: string };
