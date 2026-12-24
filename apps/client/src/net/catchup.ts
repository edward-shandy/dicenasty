import type { StateMessage } from './online';

/** States from one held-up delivery land together; the room itself always leaves time between two moves. */
const BURST_MS = 300;
/** A slow phone may trail this far behind the table before moves are left out. */
const LATE_MS = 3_000;

/**
 * Whether a move can go by without its show. After a stall the moves that were missed arrive all at once, and playing
 * each in full would leave this player behind the table while their own turn runs out. The newest one is always shown.
 */
export function oldNews(msg: StateMessage, waiting: readonly StateMessage[], now: number): boolean {
  if (!waiting.length) return false;
  // A fresh start from the server makes whatever came before it history.
  if (waiting.some((m) => m.sync)) return true;
  return waiting.length > 1 || waiting[0].receivedAt - msg.receivedAt < BURST_MS || now - msg.receivedAt > LATE_MS;
}
