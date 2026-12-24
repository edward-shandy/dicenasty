import { beforeAll, describe, expect, it } from 'vitest';
import { googleAccount } from '../src/google';
import type { Jwk } from '../src/google';

const RSA = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) };
const NOW = Date.UTC(2026, 11, 24, 12);
const S = NOW / 1000;
const GOOD = { iss: 'https://accounts.google.com', aud: 'game', sub: '1234567890', nonce: 'n1', iat: S - 5, exp: S + 3_600 };

const pack = (data: string | Uint8Array): string => Buffer.from(data).toString('base64url');

describe('Google sign-in tokens', () => {
  let ours: CryptoKeyPair;
  let other: CryptoKeyPair;
  let jwk: Jwk;
  beforeAll(async () => {
    [ours, other] = (await Promise.all([1, 2].map(() => crypto.subtle.generateKey(RSA, true, ['sign', 'verify'])))) as CryptoKeyPair[];
    jwk = { ...(await crypto.subtle.exportKey('jwk', ours.publicKey)), kid: 'k1' };
  });
  const token = async (body: object = GOOD, head: object = { alg: 'RS256', kid: 'k1' }, key = ours.privateKey) => {
    const text = `${pack(JSON.stringify(head))}.${pack(JSON.stringify(body))}`;
    return `${text}.${pack(new Uint8Array(await crypto.subtle.sign(RSA, key, new TextEncoder().encode(text))))}`;
  };
  const check = (t: unknown, nonce: unknown = 'n1', client = 'game') => googleAccount(t, nonce, client, async () => [jwk], NOW);

  it('gives the account number of a good token', async () => {
    expect(await check(await token())).toBe('1234567890');
  });

  it('refuses a token for another game, another sign-in, another issuer, or an old one', async () => {
    for (const wrong of [{ aud: 'other' }, { nonce: 'n2' }, { iss: 'https://evil.example' }, { exp: S - 120 }, { iat: S + 600 }, { sub: '' }, { exp: undefined }]) expect(await check(await token({ ...GOOD, ...wrong })), JSON.stringify(wrong)).toBeNull();
  });

  it('refuses a token signed by someone else, changed on the way, or not signed at all', async () => {
    expect(await check(await token(GOOD, undefined, other.privateKey))).toBeNull();
    const [head, , signature] = (await token()).split('.');
    expect(await check(`${head}.${pack(JSON.stringify({ ...GOOD, sub: '9' }))}.${signature}`)).toBeNull();
    expect(await check(`${pack('{"alg":"none","kid":"k1"}')}.${pack(JSON.stringify(GOOD))}.`)).toBeNull();
    expect(await check(await token(GOOD, { alg: 'RS256', kid: 'k9' }))).toBeNull();
  });

  it('refuses rubbish, and everything while the game has no client ID', async () => {
    for (const bad of [undefined, 7, '', 'a.b.c', '..', 'null.null.null']) expect(await check(bad)).toBeNull();
    expect(await check(await token(), null)).toBeNull();
    expect(await check(await token({ ...GOOD, aud: '' }), 'n1', '')).toBeNull();
  });

  it('asks for the keys again when Google has changed them', async () => {
    const asked: boolean[] = [];
    const keys = async (fresh: boolean) => (asked.push(fresh), fresh ? [jwk] : []);
    expect(await googleAccount(await token(), 'n1', 'game', keys, NOW)).toBe('1234567890');
    expect(asked).toEqual([false, true]);
  });
});
