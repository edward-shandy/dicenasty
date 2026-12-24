/**
 * Signing in with Google by going to Google's page and back. Google only tells the game an account number, because
 * that is all it asks for (`openid`): no name, no address, no picture.
 */
import { GOOGLE_CLIENT_ID } from '@dicenasty/room';

const KEY = 'dicenasty:google';
/** Someone who comes back later than this starts again. */
const PATIENCE_MS = 15 * 60_000;

interface Trip {
  state: string;
  nonce: string;
  /** The room to come back to. */
  room: string | null;
  at: number;
}

export interface Ticket {
  token: string;
  nonce: string;
}

export const googleOffered = (): boolean => !!GOOGLE_CLIENT_ID;

/** Browsers inside chat and social apps, where Google refuses to sign anyone in. */
export const insideAnApp = (agent = navigator.userAgent): boolean => /\bFBA[NV]\b|Instagram|\bLine\/|TikTok|musical_ly|Snapchat|Twitter|MicroMessenger|; wv\)/i.test(agent);

const word = (): string => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

export function googleUrl(origin: string, state: string, nonce: string): string {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = String(new URLSearchParams({ client_id: GOOGLE_CLIENT_ID, redirect_uri: `${origin}/`, response_type: 'id_token', scope: 'openid', prompt: 'select_account', state, nonce }));
  return url.href;
}

export function goToGoogle(): void {
  const trip: Trip = { state: word(), nonce: word(), room: new URLSearchParams(location.search).get('room'), at: Date.now() };
  localStorage.setItem(KEY, JSON.stringify(trip));
  location.assign(googleUrl(location.origin, trip.state, trip.nonce));
}

/** What the address says after Google: a ticket for the game server, a sign-in that came to nothing, or neither. */
export function readReturn(hash: string, kept: string | null, now: number): { ticket: Ticket | null; room: string | null } | null {
  const said = new URLSearchParams(hash.replace(/^#/, ''));
  if (!said.has('state') || !(said.has('id_token') || said.has('error'))) return null;
  let trip: Trip | null = null;
  try {
    trip = JSON.parse(kept ?? 'null') as Trip | null;
  } catch {
    // Not ours.
  }
  const ours = !!trip && trip.state === said.get('state') && now - trip.at < PATIENCE_MS;
  const token = said.get('id_token');
  return { ticket: ours && token ? { token, nonce: trip!.nonce } : null, room: ours ? trip!.room : null };
}

/** Takes the answer out of the address bar, so it is used once and never shared with a link. */
export function takeReturn(): ReturnType<typeof readReturn> {
  let kept: string | null = null;
  try {
    kept = localStorage.getItem(KEY);
  } catch {
    // No storage, no trip.
  }
  const back = readReturn(location.hash, kept, Date.now());
  if (!back) return null;
  localStorage.removeItem(KEY);
  const url = new URL(location.href);
  url.hash = '';
  if (back.room) url.searchParams.set('room', back.room);
  history.replaceState(null, '', url);
  return back;
}
