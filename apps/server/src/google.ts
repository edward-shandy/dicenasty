/** Checks the ID tokens that Google's sign-in page gives a player. */

const CERTS = 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
/** Clocks differ a little. */
const LEEWAY_S = 60;
/** An unknown key asks Google again, but not more often than this. */
const REFETCH_MS = 60_000;

export type Jwk = JsonWebKey & { kid?: string };
export type KeySource = (fresh: boolean) => Promise<Jwk[]>;

let cache: { keys: Jwk[]; at: number; until: number } | null = null;

/** Google's public keys, kept for as long as Google says they are good. */
export const googleKeys: KeySource = async (fresh) => {
  const now = Date.now();
  if (cache && now < (fresh ? cache.at + REFETCH_MS : cache.until)) return cache.keys;
  const res = await fetch(CERTS);
  if (!res.ok) throw new Error(`Google keys: ${res.status}`);
  const { keys } = (await res.json()) as { keys: Jwk[] };
  const age = Number(res.headers.get('cache-control')?.match(/max-age=(\d+)/)?.[1] ?? 300);
  cache = { keys, at: now, until: now + age * 1_000 };
  return keys;
};

const bytes = (part: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(part.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const read = (part: string): Record<string, unknown> => JSON.parse(new TextDecoder().decode(bytes(part))) as Record<string, unknown>;

/** The account number behind a token, or null when the token isn't good: not Google's, not for this game, too old, or for another sign-in. */
export async function googleAccount(token: unknown, nonce: unknown, clientId: string, keys: KeySource = googleKeys, now = Date.now()): Promise<string | null> {
  if (!clientId || typeof token !== 'string' || typeof nonce !== 'string' || !nonce) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  let head, body, signature;
  try {
    [head, body, signature] = [read(parts[0]), read(parts[1]), bytes(parts[2])];
  } catch {
    return null;
  }
  if (head?.alg !== 'RS256' || typeof head.kid !== 'string') return null;
  const named = (list: Jwk[]) => list.find((k) => k.kid === head.kid);
  const jwk = named(await keys(false)) ?? named(await keys(true));
  if (!jwk) return null;
  const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
  const key = await crypto.subtle.importKey('jwk', jwk, algorithm, false, ['verify']);
  if (!(await crypto.subtle.verify(algorithm, key, signature, new TextEncoder().encode(`${parts[0]}.${parts[1]}`)))) return null;
  const s = now / 1_000;
  const good =
    body.aud === clientId &&
    ISSUERS.includes(body.iss as string) &&
    body.nonce === nonce &&
    typeof body.exp === 'number' &&
    body.exp > s - LEEWAY_S &&
    typeof body.iat === 'number' &&
    body.iat < s + LEEWAY_S;
  return good && typeof body.sub === 'string' && body.sub ? body.sub : null;
}
