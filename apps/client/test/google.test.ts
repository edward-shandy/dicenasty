import { describe, expect, it } from 'vitest';
import { googleUrl, insideAnApp, readReturn } from '../src/net/google';

const NOW = 1_000_000_000;
const trip = (more: object = {}) => JSON.stringify({ state: 's1', nonce: 'n1', room: 'ABCD', at: NOW - 5_000, ...more });

describe('the way to Google and back', () => {
  it('asks Google for the account number and nothing else', () => {
    const q = new URL(googleUrl('https://game.example', 's1', 'n1')).searchParams;
    expect(q.get('scope')).toBe('openid');
    expect(q.get('response_type')).toBe('id_token');
    expect(q.get('redirect_uri')).toBe('https://game.example/');
    expect([q.get('state'), q.get('nonce')]).toEqual(['s1', 'n1']);
  });

  it('takes the answer to its own question, and remembers the room', () => {
    expect(readReturn('#state=s1&id_token=a.b.c', trip(), NOW)).toEqual({ ticket: { token: 'a.b.c', nonce: 'n1' }, room: 'ABCD' });
  });

  it('takes no ticket it did not ask for, that came too late, or that was called off', () => {
    const nothing = { ticket: null, room: null };
    expect(readReturn('#state=s2&id_token=a.b.c', trip(), NOW)).toEqual(nothing);
    expect(readReturn('#state=s1&id_token=a.b.c', null, NOW)).toEqual(nothing);
    expect(readReturn('#state=s1&id_token=a.b.c', '{oops', NOW)).toEqual(nothing);
    expect(readReturn('#state=s1&id_token=a.b.c', trip({ at: NOW - 3_600_000 }), NOW)).toEqual(nothing);
    expect(readReturn('#state=s1&error=access_denied', trip(), NOW)).toEqual({ ticket: null, room: 'ABCD' });
  });

  it('leaves any other address alone', () => {
    for (const hash of ['', '#', '#top', '#state=s1']) expect(readReturn(hash, trip(), NOW)).toBeNull();
  });

  it('knows the browsers inside other apps', () => {
    const phone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
    expect(insideAnApp(`${phone} Mobile/15E148 Instagram 300.0`)).toBe(true);
    expect(insideAnApp(`${phone} Safari Line/14.0.0`)).toBe(true);
    expect(insideAnApp('Mozilla/5.0 (Linux; Android 15; Pixel 9; wv) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36')).toBe(true);
    expect(insideAnApp(`${phone} Version/18.0 Mobile/15E148 Safari/604.1`)).toBe(false);
    expect(insideAnApp('Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36')).toBe(false);
  });
});
