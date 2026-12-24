import { CLOSE_NOT_FOUND, CLOSE_REPLACED, PING, PONG } from '@dicenasty/room';
import type { ClientMessage, Emote, Reward, RoomView, ServerMessage } from '@dicenasty/room';
import type { PlayerId } from '@dicenasty/engine';

import { Voice } from './voice';

export type StateMessage = Extract<ServerMessage, { t: 'state' }> & { receivedAt: number };
export type CloseReason = 'not-found' | 'replaced';

const RETRY_MS = [500, 1_000, 2_000, 4_000, 8_000];
/** How often the connection is looked after, and how long it may stay silent after a question before it counts as dead. */
const BEAT_MS = 2_500;
const SILENCE_MS = 8_000;
/** Right after the page or the network came back, a dead connection is the likelier story. */
const SUSPECT_MS = 3_000;

/** Asks the server for a fresh room code. */
export async function createRoom(): Promise<string> {
  const res = await fetch('/api/rooms', { method: 'POST' });
  if (!res.ok) throw new Error(`Couldn't create a room (${res.status})`);
  return ((await res.json()) as { code: string }).code;
}

/** Each tab keeps its own id per room, so a reload reclaims the same seat but two tabs are two players. */
function clientId(code: string): string {
  const key = `dicenasty:cid:${code}`;
  let cid = sessionStorage.getItem(key);
  if (!cid) {
    cid = crypto.randomUUID();
    sessionStorage.setItem(key, cid);
  }
  return cid;
}

/** One connection to a room, reconnecting on its own until the room is gone or opened elsewhere. */
export class OnlineRoom {
  onWelcome: (you: PlayerId | null) => void = () => {};
  onRoom: (room: RoomView) => void = () => {};
  onState: (msg: StateMessage) => void = () => {};
  onEmote: (from: PlayerId, emote: Emote) => void = () => {};
  onReward: (reward: Reward) => void = () => {};
  onError: (message: string) => void = () => {};
  onClosed: (reason: CloseReason) => void = () => {};
  /** True while the socket is open; false while it retries. */
  onLink: (up: boolean) => void = () => {};

  /** Round trip to the server in ms, or null while there is no answer. */
  ping: number | null = null;
  /** When the unanswered ping was sent, 0 for none. */
  private pingAt = 0;
  /** When the server was last heard, or this connection was started. */
  private heardAt = 0;
  private patience = SILENCE_MS;
  private beatAt = performance.now();
  private readonly beat = setInterval(() => this.lookAfter(), BEAT_MS);
  private retry: ReturnType<typeof setTimeout> | undefined;
  private readonly awake = (): void => this.wake();

  /** This player's recovery code, once there is one; the server needs it for their cards, dice and coins. */
  profile: () => string | null = () => null;

  readonly voice = new Voice((msg) => this.send(msg));

  private ws: WebSocket | null = null;
  private retries = 0;
  private stopped = false;
  private readonly endings: (() => void)[] = [];
  private readonly cid: string;

  constructor(
    readonly code: string,
    private name: string,
  ) {
    this.cid = clientId(code);
    addEventListener('online', this.awake);
    document.addEventListener('visibilitychange', this.awake);
    this.open();
  }

  send(msg: ClientMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  /** Measures the connection once; while an answer is overdue the wait so far is the ping. */
  probe(): void {
    if (this.ws?.readyState !== WebSocket.OPEN) return;
    if (this.pingAt) {
      this.ping = Math.max(this.ping ?? 0, Math.round(performance.now() - this.pingAt));
      return;
    }
    this.pingAt = performance.now();
    this.ws.send(PING);
  }

  /**
   * A phone that goes from Wi-Fi to mobile data can hold on to a dead connection for minutes without being told.
   * So the server is asked for a sign of life all the time, and when none comes this starts over with a new one.
   */
  private lookAfter(): void {
    const now = performance.now();
    const slept = now - this.beatAt > BEAT_MS * 3;
    this.beatAt = now;
    if (this.stopped || !this.ws || this.retry !== undefined) return;
    // The page itself was asleep: an answer may be waiting behind this very call, so ask again before judging.
    if (slept) {
      this.heardAt = now;
      this.pingAt = 0;
    }
    const asked = this.ws.readyState === WebSocket.CONNECTING || this.pingAt > 0;
    if (asked && now - Math.max(this.heardAt, this.pingAt) > this.patience) this.lost();
    else if (!this.pingAt) this.probe();
  }

  /** The network or the page is back: no reason to sit out the rest of a long wait. */
  private wake(): void {
    if (this.stopped || document.hidden) return;
    if (this.retry === undefined) {
      this.patience = SUSPECT_MS;
      return this.lookAfter();
    }
    clearTimeout(this.retry);
    this.retries = 0;
    this.open();
  }

  /** Lets go of this connection, dead or closed, and tries again after a pause. */
  private lost(): void {
    const ws = this.ws;
    this.ws = null;
    ws?.close();
    this.ping = null;
    this.pingAt = 0;
    this.onLink(false);
    this.retry = setTimeout(() => this.open(), RETRY_MS[Math.min(this.retries++, RETRY_MS.length - 1)]);
  }

  /** Tells the room what this player brings now. */
  sendProfile(): void {
    const code = this.profile();
    if (code) this.send({ t: 'profile', code });
  }

  rename(name: string): void {
    this.name = name;
    this.send({ t: 'rename', name });
  }

  /** Runs once this room is left for good. */
  whenClosed(run: () => void): void {
    this.endings.push(run);
  }

  close(): void {
    this.stop();
    for (const run of this.endings.splice(0)) run();
    this.voice.dispose();
    this.ws?.close(1000, 'Left the room');
  }

  private stop(): void {
    this.stopped = true;
    clearInterval(this.beat);
    clearTimeout(this.retry);
    removeEventListener('online', this.awake);
    document.removeEventListener('visibilitychange', this.awake);
  }

  private open(): void {
    this.retry = undefined;
    this.patience = SILENCE_MS;
    this.heardAt = performance.now();
    const url = new URL(`/api/rooms/${this.code}/ws`, location.href);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    url.searchParams.set('cid', this.cid);
    url.searchParams.set('name', this.name);
    const ws = new WebSocket(url);
    this.ws = ws;
    ws.addEventListener('open', () => {
      if (this.ws !== ws) return ws.close();
      this.heardAt = performance.now();
      this.retries = 0;
      this.voice.reconnected();
      this.sendProfile();
      this.onLink(true);
    });
    ws.addEventListener('message', (e) => {
      if (this.ws !== ws) return;
      this.heardAt = performance.now();
      this.patience = SILENCE_MS;
      if (e.data === PONG) {
        if (this.pingAt) this.ping = Math.round(performance.now() - this.pingAt);
        this.pingAt = 0;
        return;
      }
      let msg: ServerMessage;
      try {
        msg = JSON.parse(String(e.data)) as ServerMessage;
      } catch {
        return;
      }
      if (msg.t === 'welcome') this.onWelcome(msg.you);
      else if (msg.t === 'room') this.onRoom(msg.room);
      else if (msg.t === 'state') this.onState({ ...msg, receivedAt: performance.now() });
      else if (msg.t === 'emote') this.onEmote(msg.from, msg.emote);
      else if (msg.t === 'reward') this.onReward(msg.reward);
      else if (msg.t === 'rtc') this.voice.signal(msg.from, msg.data);
      else if (msg.t === 'error') this.onError(msg.message);
    });
    ws.addEventListener('close', (e) => {
      if (this.ws !== ws || this.stopped) return;
      if (e.code === CLOSE_NOT_FOUND || e.code === CLOSE_REPLACED) {
        this.stop();
        this.voice.dispose();
        this.onClosed(e.code === CLOSE_NOT_FOUND ? 'not-found' : 'replaced');
        return;
      }
      this.lost();
    });
  }
}
