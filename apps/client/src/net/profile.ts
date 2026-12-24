import type { Gear, TokenId } from '@dicenasty/engine';
import { gearFor, readProfileCode } from '@dicenasty/room';
import type { Profile, ProfileError as RuleCode, ProfileOp, ProfileReply, ProfileRequest } from '@dicenasty/room';

const KEY = 'dicenasty:profile';

/** Why the server said no: a rule, a code nobody has, or no answer at all. */
export class ProfileFailure extends Error {
  constructor(readonly code: RuleCode | 'no-profile' | 'not-gm' | 'gm-off' | 'offline') {
    super(code);
  }
}

const ask = (op: ProfileOp, body: ProfileRequest): Promise<ProfileReply> => post(`/api/profile/${op}`, body);

async function post(path: string, body: object): Promise<ProfileReply> {
  let answer: unknown;
  let ok = false;
  try {
    const res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    ok = res.ok;
    answer = await res.json();
  } catch {
    throw new ProfileFailure('offline');
  }
  const error = (answer as { error?: string } | null)?.error;
  if (ok && !error) return answer as ProfileReply;
  throw new ProfileFailure(['poor', 'owned', 'unknown', 'locked', 'too-soon', 'no-profile', 'not-gm', 'gm-off'].includes(error ?? '') ? (error as RuleCode) : 'offline');
}

/**
 * This browser's coins, cards and dice. The server keeps the real ones and does all the counting; here is only the
 * recovery code that leads to them, and what they looked like last time, so matches on this device know their gear.
 */
class Wallet {
  code: string | null = null;
  profile: Profile | null = null;
  private readonly listeners = new Set<() => void>();
  private opening: Promise<Profile> | null = null;

  constructor() {
    this.read();
    // Another tab has bought something.
    globalThis.addEventListener?.('storage', (e) => {
      if (e.key !== KEY) return;
      this.read();
      this.tell();
    });
  }

  private read(): void {
    try {
      const { code, profile } = JSON.parse(localStorage.getItem(KEY) ?? '{}') as { code?: string; profile?: Profile };
      this.code = readProfileCode(code);
      this.profile = this.code ? (profile ?? null) : null;
    } catch {
      this.code = this.profile = null;
    }
  }

  private tell(): void {
    for (const run of this.listeners) run();
  }

  private keep(code: string, profile: Profile): Profile {
    this.code = code;
    this.profile = profile;
    try {
      localStorage.setItem(KEY, JSON.stringify({ code, profile }));
    } catch {
      // Private browsing: it lasts as long as the page.
    }
    this.tell();
    return profile;
  }

  onChange(run: () => void): () => void {
    this.listeners.add(run);
    return () => this.listeners.delete(run);
  }

  /** The latest profile from the server; a new player gets one now. */
  open(): Promise<Profile> {
    this.opening ??= (async () => {
      const { code } = this;
      if (code) {
        try {
          return this.keep(code, (await ask('load', { code })).profile);
        } catch (err) {
          if (!(err instanceof ProfileFailure) || err.code !== 'no-profile') throw err;
        }
      }
      const made = await ask('create', {});
      return this.keep(made.code!, made.profile);
    })().finally(() => (this.opening = null));
    return this.opening;
  }

  /** Buys, draws, wears or earns something. */
  async run(op: Exclude<ProfileOp, 'create' | 'load'>, req: ProfileRequest = {}): Promise<ProfileReply> {
    if (!this.code) await this.open();
    const code = this.code!;
    const reply = await ask(op, { ...req, code });
    this.keep(code, reply.profile);
    return reply;
  }

  /** Coins from the game master. The key goes to the server and is not kept here. */
  async gift(key: string, coins: number): Promise<void> {
    await this.fromGm('coins', { key, coins });
  }

  /** The game master's own die, ready to throw. */
  async gmDie(key: string): Promise<void> {
    await this.fromGm('die', { key });
  }

  private async fromGm(what: 'coins' | 'die', body: object): Promise<void> {
    if (!this.code) await this.open();
    const code = this.code!;
    this.keep(code, (await post(`/api/gm/${what}`, { ...body, code })).profile);
  }

  /** Brings back the profile behind a recovery code, in place of the one here. */
  async restore(raw: string): Promise<Profile> {
    const code = readProfileCode(raw);
    if (!code) throw new ProfileFailure('no-profile');
    return this.keep(code, (await ask('load', { code })).profile);
  }

  /** The room paid out a match. */
  setCoins(coins: number): void {
    if (this.code && this.profile) this.keep(this.code, { ...this.profile, coins });
  }

  /** What this player brings when they sit as `token`. */
  gear(token: TokenId): Gear | undefined {
    const gear = this.profile && gearFor(this.profile, token);
    return gear && Object.keys(gear).length ? gear : undefined;
  }
}

export const wallet = new Wallet();

/** What went wrong, in words for the player. */
export const failureText = (err: unknown): string =>
  ({
    poor: "You don't have enough for that yet.",
    owned: 'You already have that one.',
    unknown: "That isn't available.",
    locked: "You don't have that one yet.",
    'too-soon': 'That was too quick. Try again in a moment.',
    'no-profile': 'No player has that code. Check it and try again.',
    'not-gm': "That isn't the game master's key.",
    'gm-off': 'The game server has no GM_KEY yet, or it is shorter than 16 characters.',
    offline: "Couldn't reach the game server. Try again in a moment.",
  })[err instanceof ProfileFailure ? err.code : 'offline'];
