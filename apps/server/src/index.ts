import { DurableObject } from 'cloudflare:workers';
import {
  CID_PATTERN,
  CLOSE_NOT_FOUND,
  CLOSE_REPLACED,
  CODE_ALPHABET,
  CODE_PATTERN,
  GOOGLE_CLIENT_ID,
  MAX_SIGNAL,
  PING,
  PONG,
  PROFILE_OPS,
  ProfileRuleError,
  RoomCore,
  giveCoins, giveGmDie,
  newProfile,
  newProfileCode,
  readProfileCode,
  rewardOnline,
  rewardSolo,
  runProfile,
  luggageOf,
  signIn,
  upgradeProfile,
} from '@dicenasty/room';
import type { ClientMessage, Luggage, Out, Profile, ProfileOp, ProfileReply, ProfileRequest, Reward, RoomData, SignInRequest } from '@dicenasty/room';
import { googleAccount } from './google';

interface Env {
  ROOM: DurableObjectNamespace<Room>;
  PROFILE: DurableObjectNamespace<PlayerProfile>;
  ACCOUNT: DurableObjectNamespace<Account>;
  ASSETS: Fetcher;
  /** Optional Cloudflare TURN key: relays the voice chat where a phone network or firewall blocks a direct link. */
  TURN_KEY_ID?: string;
  TURN_KEY_API_TOKEN?: string;
  /** The game master's key, for handing out coins. Without it nobody can. */
  GM_KEY?: string;
}

interface Attachment {
  cid: string;
}

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const randomCode = (): string => Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');

const roomStub = (env: Env, code: string) => env.ROOM.get(env.ROOM.idFromName(code));

/** Fair numbers for packs, which players spend coins on. */
const random = (): number => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

async function hashed(text: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** The name a profile is stored under: a hash, so a room or a log that knows it can't open the profile. */
const walletName = hashed;

const profileStub = (env: Env, wallet: string) => env.PROFILE.get(env.PROFILE.idFromName(wallet));

/** One Durable Object per player: coins, cards, dice and what they have on. Nothing in it says who they are. */
export class PlayerProfile extends DurableObject<Env> {
  private profile: Profile | null = null;
  /** The Google account that leads here, as a hash. */
  private owner: string | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      const kept = await ctx.storage.get<Profile>('profile');
      this.profile = kept ? upgradeProfile(kept) : null;
      this.owner = (await ctx.storage.get<string>('owner')) ?? null;
    });
  }

  /** Runs one request from the player's own page; null when there is no such profile. */
  async run(op: ProfileOp, req: ProfileRequest): Promise<Omit<ProfileReply, 'code'> | { error: string } | null> {
    if (op === 'create') this.profile ??= newProfile();
    if (!this.profile) return null;
    // Works on a copy, so a refused request changes nothing.
    const next = structuredClone(this.profile);
    try {
      const result = runProfile(next, op, req, random, Date.now());
      if (op !== 'load') await this.keep(next);
      return { profile: next, linked: !!this.owner, ...result };
    } catch (err) {
      if (err instanceof ProfileRuleError) return { error: err.code };
      throw err;
    }
  }

  async look(): Promise<{ profile: Profile; owner: string | null } | null> {
    return this.profile && { profile: this.profile, owner: this.owner };
  }

  async setOwner(owner: string | null): Promise<void> {
    if (!this.profile) return;
    this.owner = owner;
    if (owner) await this.ctx.storage.put('owner', owner);
    else await this.ctx.storage.delete('owner');
  }

  /** Coins or the game master's die; only `gmApi` calls this, after checking the key. */
  async gift(gift: { coins?: unknown; die?: unknown }): Promise<{ profile: Profile; linked: boolean } | { error: string } | null> {
    if (!this.profile) return null;
    const next = structuredClone(this.profile);
    try {
      if (gift.die === true) giveGmDie(next);
      else giveCoins(next, gift.coins);
      await this.keep(next);
      return { profile: next, linked: !!this.owner };
    } catch (err) {
      if (err instanceof ProfileRuleError) return { error: err.code };
      throw err;
    }
  }

  async luggage(): Promise<Luggage | null> {
    return this.profile && luggageOf(this.profile);
  }

  /** Called by a room when a match ends. */
  async reward(online: boolean, won: boolean): Promise<Reward | null> {
    if (!this.profile) return null;
    const next = structuredClone(this.profile);
    try {
      const reward = online ? rewardOnline(next, won, Date.now()) : rewardSolo(next, won, Date.now());
      await this.keep(next);
      return reward;
    } catch (err) {
      if (err instanceof ProfileRuleError) return null;
      throw err;
    }
  }

  private async keep(profile: Profile): Promise<void> {
    this.profile = profile;
    await this.ctx.storage.put('profile', profile);
  }
}

/** One Durable Object per Google account, named by a hash of its number: only the recovery code of its profile is in it. */
export class Account extends DurableObject<Env> {
  async linked(): Promise<string | null> {
    return (await this.ctx.storage.get<string>('code')) ?? null;
  }

  async link(code: string, instead: string | null): Promise<string> {
    // Nothing else reaches the storage in between, so two devices can't both win.
    const now = await this.linked();
    if (now !== instead) return now ?? '';
    await this.ctx.storage.put('code', code);
    return code;
  }
}

/** One Durable Object per room code: it owns the room's state, sockets and timers. */
export class Room extends DurableObject<Env> {
  private core: RoomCore | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
    ctx.blockConcurrencyWhile(async () => {
      const data = await ctx.storage.get<RoomData>('room');
      if (!data) return;
      this.core = new RoomCore(data);
      // After a restart only the sockets that are still open count as connected.
      const live = new Set(ctx.getWebSockets().map((ws) => this.cidOf(ws)));
      for (const seat of data.seats) seat.connected = !!seat.cid && live.has(seat.cid);
    });
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === 'POST' && url.pathname === '/create') {
      if (this.core) return new Response('Room exists', { status: 409 });
      this.core = RoomCore.create(url.searchParams.get('code') ?? '');
      await this.save();
      return new Response(null, { status: 201 });
    }
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected WebSocket', { status: 426 });

    const [client, server] = Object.values(new WebSocketPair());
    if (!this.core) {
      server.accept();
      server.close(CLOSE_NOT_FOUND, 'Room not found');
      return new Response(null, { status: 101, webSocket: client });
    }
    const requested = url.searchParams.get('cid') ?? '';
    const cid = CID_PATTERN.test(requested) ? requested : crypto.randomUUID();
    // A newer tab with the same id replaces the old socket.
    for (const old of this.ctx.getWebSockets(cid)) old.close(CLOSE_REPLACED, 'Opened somewhere else');
    this.ctx.acceptWebSocket(server, [cid]);
    server.serializeAttachment({ cid } satisfies Attachment);
    this.deliver(this.core.join(cid, url.searchParams.get('name'), Date.now()));
    await this.save();
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    if (!this.core || typeof raw !== 'string' || raw.length > MAX_SIGNAL + 1_000) return;
    let msg: ClientMessage;
    try {
      msg = JSON.parse(raw) as ClientMessage;
    } catch {
      return;
    }
    if (msg?.t === 'profile') return this.readProfile(this.cidOf(ws), msg.code);
    this.deliver(this.core.message(this.cidOf(ws), msg, Date.now()));
    // These only pass through; there is nothing new to keep.
    if (msg?.t !== 'rtc' && msg?.t !== 'emote') await this.save();
    await this.payOut();
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    await this.dropped(ws);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.dropped(ws);
  }

  async alarm(): Promise<void> {
    if (!this.core) return;
    this.deliver(this.core.tick(Date.now()));
    await this.save();
    await this.payOut();
  }

  /** Looks up what this player brings to the table. */
  private async readProfile(cid: string, raw: unknown): Promise<void> {
    const code = readProfileCode(raw);
    if (!code || !this.core) return;
    const wallet = await walletName(code);
    const luggage = await profileStub(this.env, wallet).luggage();
    if (!luggage) return;
    this.deliver(this.core.setBelongings(cid, { ...luggage, wallet }));
    await this.save();
  }

  /** Pays everyone who finished the match that has just ended. */
  private async payOut(): Promise<void> {
    const due = this.core?.takePayouts() ?? [];
    if (!due.length) return;
    // Marked as paid before any money moves: a restart in between may cost a reward but never pays it twice.
    await this.ctx.storage.put('room', this.core!.data);
    await Promise.all(
      due.map(async ({ cid, wallet, online, won }) => {
        const reward = await profileStub(this.env, wallet).reward(online, won);
        if (reward) this.deliver([{ to: cid, msg: { t: 'reward', reward } }]);
      }),
    );
  }

  private async dropped(ws: WebSocket): Promise<void> {
    if (!this.core) return;
    const cid = this.cidOf(ws);
    // Only the tab's last socket going away means the player left.
    if (this.ctx.getWebSockets(cid).some((other) => other !== ws && other.readyState === WebSocket.OPEN)) return;
    this.deliver(this.core.leave(cid, Date.now()));
    await this.save();
  }

  private cidOf(ws: WebSocket): string {
    return (ws.deserializeAttachment() as Attachment | null)?.cid ?? '';
  }

  private deliver(outs: Out[]): void {
    for (const { to, msg } of outs) {
      const text = JSON.stringify(msg);
      for (const ws of this.ctx.getWebSockets(to === '*' ? undefined : to)) {
        try {
          ws.send(text);
        } catch {
          // The socket is closing; its close handler will tidy up.
        }
      }
    }
  }

  private async save(): Promise<void> {
    if (!this.core) return;
    await this.ctx.storage.put('room', this.core.data);
    const wake = this.core.data.wakeAt;
    if (wake === null) await this.ctx.storage.deleteAlarm();
    else await this.ctx.storage.setAlarm(wake);
  }
}

/**
 * Chat apps only read absolute image URLs, so the page's link-preview tags get this host's origin, and an
 * invite link (`?room=CODE`) names the room.
 */
function withLinkPreview(page: Response, url: URL): Response {
  if (!page.headers.get('content-type')?.includes('text/html')) return page;
  const code = url.searchParams.get('room')?.toUpperCase() ?? '';
  const invite = CODE_PATTERN.test(code);
  const set = (value: string) => ({ element: (e: Element) => void e.setAttribute('content', value) });
  return new HTMLRewriter()
    .on('meta[property="og:image"]', set(`${url.origin}/og.jpg`))
    .on('meta[property="og:title"]', set(invite ? `Join my Dicenasty game · room ${code}` : 'Dicenasty'))
    .on('head', { element: (e) => void e.append(`<meta property="og:url" content="${url.origin}${invite ? `/?room=${code}` : '/'}" />`, { html: true }) })
    .transform(page);
}

/** Public STUN servers tell a browser its own address, which is enough for a direct voice link on most home Wi-Fi. */
const STUN = { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] };

/** The servers a browser needs to set up the voice chat; with a TURN key, also relay credentials for one day. */
async function iceServers(env: Env): Promise<Response> {
  const servers: unknown[] = [STUN];
  if (env.TURN_KEY_ID && env.TURN_KEY_API_TOKEN) {
    try {
      const res = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`, {
        method: 'POST',
        headers: { authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`, 'content-type': 'application/json' },
        body: JSON.stringify({ ttl: 86_400 }),
      });
      if (res.ok) servers.push(...[((await res.json()) as { iceServers?: unknown }).iceServers ?? []].flat());
    } catch {
      // The relay is a bonus: without it voice still works wherever a direct link does.
    }
  }
  return new Response(JSON.stringify({ iceServers: servers }), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}

/** `POST /api/profile/<op>`. The recovery code travels in the body, never in the address. */
async function profileApi(env: Env, op: ProfileOp, request: Request): Promise<Response> {
  let req: ProfileRequest;
  try {
    const text = await request.text();
    req = text.length > 2_000 ? {} : ((JSON.parse(text) as ProfileRequest) ?? {});
  } catch {
    return json({ error: 'bad-request' }, 400);
  }
  const code = op === 'create' ? newProfileCode((below) => Math.floor(random() * below)) : readProfileCode(req.code);
  if (!code) return json({ error: 'no-profile' }, 404);
  const result = await profileStub(env, await walletName(code)).run(op, req);
  if (!result) return json({ error: 'no-profile' }, 404);
  if ('error' in result) return json(result, 409);
  return json(op === 'create' ? { ...result, code } : result);
}

/** `POST /api/account/google`: who the player is comes from Google's token, never from what the page says. */
async function accountApi(env: Env, request: Request): Promise<Response> {
  let req: SignInRequest;
  try {
    const text = await request.text();
    req = text.length > 6_000 ? {} : ((JSON.parse(text) as SignInRequest) ?? {});
  } catch {
    return json({ error: 'bad-request' }, 400);
  }
  let number: string | null;
  try {
    number = await googleAccount(req.token, req.nonce, GOOGLE_CLIENT_ID);
  } catch (err) {
    console.warn('Could not check a Google sign-in', err);
    return json({ error: 'offline' }, 503);
  }
  if (!number) return json({ error: 'not-google' }, 403);
  const stub = (account: string) => env.ACCOUNT.get(env.ACCOUNT.idFromName(account));
  const profile = async (code: string) => profileStub(env, await walletName(code));
  const reply = await signIn(
    { linked: (account) => stub(account).linked(), link: (account, code, instead) => stub(account).link(code, instead) },
    {
      look: async (code) => (await profile(code)).look(),
      create: async () => {
        const code = newProfileCode((below) => Math.floor(random() * below));
        await (await profile(code)).run('create', {});
        return code;
      },
      setOwner: async (code, owner) => (await profile(code)).setOwner(owner),
    },
    await hashed(`google:${number}`),
    req,
  );
  return json(reply);
}

/** A shorter key could be guessed, so it doesn't count as one. */
const GM_KEY_MIN = 16;

/** The key as set in the dashboard, without a space or line break that was pasted along; null when there is none to use. */
const gmKey = (env: Env): string | null => {
  const key = env.GM_KEY?.trim() ?? '';
  return key.length < GM_KEY_MIN ? null : key;
};

async function isKey(real: string, key: unknown): Promise<boolean> {
  if (typeof key !== 'string') return false;
  // Hashes have one length, so the comparison takes the same time however close the guess is.
  const [a, b] = await Promise.all([key.trim(), real].map((k) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(k))));
  return crypto.subtle.timingSafeEqual(a, b);
}

/** `POST /api/gm/gift` with `{ key, code, coins }` or `{ key, code, die: true }`: the game master gives a player coins, or the game master's die. */
async function gmApi(env: Env, request: Request): Promise<Response> {
  let req: { key?: unknown; code?: unknown; coins?: unknown; die?: unknown };
  try {
    const text = await request.text();
    req = text.length > 2_000 ? {} : (JSON.parse(text) ?? {});
  } catch {
    return json({ error: 'bad-request' }, 400);
  }
  const real = gmKey(env);
  if (!real) return json({ error: 'gm-off' }, 403);
  if (!(await isKey(real, req.key))) return json({ error: 'not-gm' }, 403);
  const code = readProfileCode(req.code);
  const result = code && (await profileStub(env, await walletName(code)).gift({ coins: req.coins, die: req.die }));
  if (!result) return json({ error: 'no-profile' }, 404);
  return json(result, 'error' in result ? 409 : 200);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api/rooms' && request.method === 'POST') {
      for (let attempt = 0; attempt < 8; attempt++) {
        const code = randomCode();
        const res = await roomStub(env, code).fetch(`https://room/create?code=${code}`, { method: 'POST' });
        if (res.status === 201) return json({ code });
      }
      return json({ error: 'No free room code, try again' }, 503);
    }
    const op = url.pathname.match(/^\/api\/profile\/(\w+)$/)?.[1] as ProfileOp | undefined;
    if (op) return request.method === 'POST' && PROFILE_OPS.includes(op) ? profileApi(env, op, request) : json({ error: 'bad-request' }, 405);
    if (url.pathname === '/api/account/google') return request.method === 'POST' ? accountApi(env, request) : json({ error: 'bad-request' }, 405);
    if (url.pathname === '/api/gm/gift') return request.method === 'POST' ? gmApi(env, request) : json({ error: 'bad-request' }, 405);
    if (url.pathname === '/api/turn') return iceServers(env);
    const match = url.pathname.match(/^\/api\/rooms\/([A-Za-z]{4})\/ws$/);
    if (match) {
      const code = match[1].toUpperCase();
      if (!CODE_PATTERN.test(code)) return new Response('Bad room code', { status: 400 });
      return roomStub(env, code).fetch(request);
    }
    if (url.pathname === '/') return withLinkPreview(await env.ASSETS.fetch(request), url);
    return new Response('Not found', { status: 404 });
  },
} satisfies ExportedHandler<Env>;
