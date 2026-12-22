import { DurableObject } from 'cloudflare:workers';
import { CID_PATTERN, CLOSE_NOT_FOUND, CLOSE_REPLACED, CODE_ALPHABET, CODE_PATTERN, PING, PONG, RoomCore } from '@dicenasty/room';
import type { ClientMessage, Out, RoomData } from '@dicenasty/room';

interface Env {
  ROOM: DurableObjectNamespace<Room>;
  ASSETS: Fetcher;
}

interface Attachment {
  cid: string;
}

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const randomCode = (): string => Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');

const roomStub = (env: Env, code: string) => env.ROOM.get(env.ROOM.idFromName(code));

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
    if (!this.core || typeof raw !== 'string' || raw.length > 4_096) return;
    let msg: ClientMessage;
    try {
      msg = JSON.parse(raw) as ClientMessage;
    } catch {
      return;
    }
    this.deliver(this.core.message(this.cidOf(ws), msg, Date.now()));
    await this.save();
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
