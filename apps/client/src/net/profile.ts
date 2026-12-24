import type { Gear, TokenId } from '@dicenasty/engine';
import { gearFor, readProfileCode, wantedToken } from '@dicenasty/room';
import type { Profile, ProfileError as RuleCode, ProfileOp, ProfileReply, ProfileRequest, Reward, SignInReply } from '@dicenasty/room';
import type { Ticket } from './google';
import { say } from '../i18n';
import { forgetName, nameIsKept, nameIsNew, nickname, onRename, takeName } from '../nickname';

const KEY = 'dicenasty:profile';

/** Why the server said no: a rule, a code nobody has, or no answer at all. */
export class ProfileFailure extends Error {
  constructor(readonly code: RuleCode | 'no-profile' | 'not-gm' | 'gm-off' | 'not-google' | 'offline') {
    super(code);
  }
}

const ask = (op: ProfileOp, body: ProfileRequest): Promise<ProfileReply> => post<ProfileReply>(`/api/profile/${op}`, body);

async function post<T>(path: string, body: object): Promise<T> {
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
  if (ok && !error) return answer as T;
  throw new ProfileFailure(['poor', 'owned', 'unknown', 'locked', 'too-soon', 'top', 'no-profile', 'not-gm', 'gm-off', 'not-google'].includes(error ?? '') ? (error as RuleCode) : 'offline');
}

/**
 * This browser's coins, cards and dice. The server keeps the real ones and does all the counting; here is only the
 * recovery code that leads to them, and what they looked like last time, so matches on this device know their gear.
 */
class Wallet {
  code: string | null = null;
  profile: Profile | null = null;
  /** A Google account leads to this profile too. */
  linked = false;
  private readonly listeners = new Set<() => void>();
  private opening: Promise<Profile> | null = null;
  private naming = 0;

  constructor() {
    this.read();
    onRename(() => this.sendName());
    // Another tab has bought something.
    globalThis.addEventListener?.('storage', (e) => {
      if (e.key !== KEY) return;
      this.read();
      this.tell();
    });
  }

  private read(): void {
    try {
      const { code, profile, linked } = JSON.parse(localStorage.getItem(KEY) ?? '{}') as { code?: string; profile?: Profile; linked?: boolean };
      this.code = readProfileCode(code);
      this.profile = this.code ? (profile ?? null) : null;
      this.linked = !!this.code && linked === true;
    } catch {
      this.code = this.profile = null;
      this.linked = false;
    }
  }

  private tell(): void {
    for (const run of this.listeners) run();
  }

  private keep(code: string, profile: Profile, linked = this.linked): Profile {
    // Someone else's things, or one's own from another device, come with the name they have there.
    if (code !== this.code && profile.name) nameIsKept();
    if (takeName(profile.name)) this.sendName();
    this.code = code;
    this.linked = linked;
    this.profile = profile;
    try {
      localStorage.setItem(KEY, JSON.stringify({ code, profile, linked }));
    } catch {
      // Private browsing: it lasts as long as the page.
    }
    this.tell();
    return profile;
  }

  /** Saves the nickname with the profile, once the player has finished typing it. */
  private sendName(): void {
    clearTimeout(this.naming);
    this.naming = window.setTimeout(() => void this.saveName(), 600);
  }

  private async saveName(): Promise<void> {
    clearTimeout(this.naming);
    const { code } = this;
    if (!code) return;
    const name = nickname();
    try {
      const { profile } = await ask('name', { code, name });
      if (code !== this.code) return;
      if (nickname() === name) nameIsKept();
      this.keep(code, profile);
    } catch {
      // It stays marked as new, so the next time the profile loads it goes along.
    }
  }

  onChange(run: () => void): () => void {
    this.listeners.add(run);
    return () => this.listeners.delete(run);
  }

  private async fetch(code: string): Promise<Profile> {
    const { profile, linked } = await ask('load', { code });
    return this.keep(code, profile, !!linked);
  }

  /** The latest profile from the server; a new player gets one now. */
  open(): Promise<Profile> {
    this.opening ??= (async () => {
      const { code } = this;
      if (code) {
        try {
          return await this.fetch(code);
        } catch (err) {
          if (!(err instanceof ProfileFailure) || err.code !== 'no-profile') throw err;
        }
      }
      const made = await ask('create', {});
      return this.keep(made.code!, made.profile, false);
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

  /** Coins, or the game master's die. The key goes to the server and is not kept here. */
  async gift(key: string, gift: { coins: number } | { die: true }): Promise<void> {
    if (!this.code) await this.open();
    const code = this.code!;
    this.keep(code, (await post<ProfileReply>('/api/gm/gift', { key, code, ...gift })).profile);
  }

  /** Brings back the profile behind a recovery code, in place of the one here. */
  async restore(raw: string): Promise<Profile> {
    const code = readProfileCode(raw);
    if (!code) throw new ProfileFailure('no-profile');
    return this.fetch(code);
  }

  /** Trades what Google gave for this player's profile; with one on each side the server asks which to `keep`. */
  async signIn(ticket: Ticket, keep?: 'account' | 'device'): Promise<SignInReply> {
    const reply = await post<SignInReply>('/api/account/google', { ...ticket, code: this.code ?? undefined, keep });
    if ('code' in reply) this.keep(reply.code, reply.profile, true);
    return reply;
  }

  /** This device starts afresh; everything stays with the Google account. */
  async signOut(): Promise<void> {
    if (!this.linked) return;
    if (nameIsNew()) await this.saveName();
    clearTimeout(this.naming);
    forgetName();
    this.code = this.profile = null;
    this.linked = false;
    localStorage.removeItem(KEY);
    this.tell();
    await this.open().catch(() => {});
  }

  /** The room paid out a match. */
  paid({ coins, exp }: Reward): void {
    const p = this.profile;
    if (this.code && p) this.keep(this.code, { ...p, coins, ...(exp && { exp: exp.now, freePacks: (p.freePacks ?? 0) + exp.packs }) });
  }

  /** The explorer this player wants to sit as. */
  get token(): TokenId | undefined {
    return this.profile ? wantedToken(this.profile) : undefined;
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
    poor: say("You don't have enough for that yet."),
    owned: say('You already have that one.'),
    unknown: say("That isn't available."),
    locked: say("You don't have that one yet."),
    top: say('This card is at its highest level.'),
    'too-soon': say('That was too quick. Try again in a moment.'),
    'no-profile': say('No player has that code. Check it and try again.'),
    'not-gm': say("That isn't the game master's key."),
    'gm-off': say('The game server has no GM_KEY yet, or it is shorter than 16 characters.'),
    'not-google': say("Google's answer wasn't valid any more. Sign in again."),
    offline: say("Couldn't reach the game server. Try again in a moment."),
  })[err instanceof ProfileFailure ? err.code : 'offline'];
