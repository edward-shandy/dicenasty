import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PING, PONG } from '@dicenasty/room';
import { OnlineRoom } from '../src/net/online';
import { fpsHealth, pingHealth, rate } from '../src/view/pulse';

describe('readout', () => {
  it('turns a frame count into frames per second', () => {
    expect(rate(60, 1_000)).toBe(60);
    expect(rate(31, 1_030)).toBe(30);
    expect(rate(5, 0)).toBe(0);
  });

  it('grades the connection and the frame rate', () => {
    expect([40, 200, 900].map(pingHealth)).toEqual(['good', 'fair', 'poor']);
    expect([60, 40, 12].map(fpsHealth)).toEqual(['good', 'fair', 'poor']);
  });
});

/** Just enough of a WebSocket to play the server's side. */
class FakeSocket extends EventTarget {
  static OPEN = 1;
  static CONNECTING = 0;
  static last: FakeSocket;
  readyState = 1;
  sent: string[] = [];
  constructor() {
    super();
    FakeSocket.last = this;
  }
  send(text: string): void {
    this.sent.push(text);
  }
  closed = false;
  close(): void {
    this.closed = true;
  }
  say(data: string): void {
    this.dispatchEvent(Object.assign(new Event('message'), { data }));
  }
}

describe('ping', () => {
  let now = 0;
  const page = new EventTarget();
  beforeEach(() => {
    now = 1_000;
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    vi.stubGlobal('document', Object.assign(new EventTarget(), { hidden: false }));
    vi.stubGlobal('addEventListener', page.addEventListener.bind(page));
    vi.stubGlobal('removeEventListener', page.removeEventListener.bind(page));
    vi.stubGlobal('WebSocket', FakeSocket);
    vi.stubGlobal('location', { href: 'http://localhost/' });
    vi.stubGlobal('sessionStorage', { getItem: () => 'me', setItem: () => {} });
    vi.spyOn(performance, 'now').mockImplementation(() => now);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('measures the round trip and leaves game messages alone', () => {
    const room = new OnlineRoom('ABCD', 'Host');
    const states = vi.fn();
    room.onRoom = states;
    room.probe();
    expect(FakeSocket.last.sent).toEqual([PING]);
    expect(room.ping).toBeNull();
    now += 84;
    FakeSocket.last.say(PONG);
    expect(room.ping).toBe(84);
    expect(states).not.toHaveBeenCalled();
    FakeSocket.last.say('{"t":"room","room":{}}');
    expect(states).toHaveBeenCalledOnce();
  });

  it('shows a stalled connection as a growing ping instead of piling up questions', () => {
    const room = new OnlineRoom('ABCD', 'Host');
    room.probe();
    now += 2_000;
    room.probe();
    expect(FakeSocket.last.sent).toHaveLength(1);
    expect(room.ping).toBe(2_000);
  });

  it('forgets the ping when the connection drops', () => {
    const room = new OnlineRoom('ABCD', 'Host');
    room.probe();
    FakeSocket.last.say(PONG);
    FakeSocket.last.dispatchEvent(Object.assign(new Event('close'), { code: 1006 }));
    expect(room.ping).toBeNull();
    room.close();
  });

  /** Lets time go by the way a page sees it: the clock and the timers together. */
  const pass = (ms: number): void => {
    for (let left = ms; left > 0; left -= 500) {
      now += 500;
      vi.advanceTimersByTime(500);
    }
  };

  it('gives up on a connection that has gone silent and opens another', () => {
    const room = new OnlineRoom('ABCD', 'Host');
    const link = vi.fn();
    room.onLink = link;
    const dead = FakeSocket.last;
    pass(9_000);
    expect(dead.closed).toBe(false);
    pass(6_000);
    expect(dead.closed).toBe(true);
    expect(link).toHaveBeenCalledWith(false);
    expect(FakeSocket.last).not.toBe(dead);
    // The old one finally hears that it closed: that is no news any more.
    const fresh = FakeSocket.last;
    dead.dispatchEvent(Object.assign(new Event('close'), { code: 1006 }));
    pass(500);
    expect(FakeSocket.last).toBe(fresh);
    room.close();
  });

  it('keeps a connection that answers, however long the match', () => {
    const room = new OnlineRoom('ABCD', 'Host');
    const only = FakeSocket.last;
    for (let i = 0; i < 60; i++) {
      pass(1_000);
      only.say(PONG);
    }
    expect(FakeSocket.last).toBe(only);
    expect(only.closed).toBe(false);
    room.close();
  });

  it('does not blame the connection for the time the page slept', () => {
    const room = new OnlineRoom('ABCD', 'Host');
    const only = FakeSocket.last;
    pass(3_000);
    now += 600_000;
    pass(3_000);
    expect(only.closed).toBe(false);
    room.close();
  });

  it('tries again at once when the network is back', () => {
    const room = new OnlineRoom('ABCD', 'Host');
    const drop = () => FakeSocket.last.dispatchEvent(Object.assign(new Event('close'), { code: 1006 }));
    for (let i = 0; i < 4; i++) {
      drop();
      pass(4_500);
    }
    drop();
    const before = FakeSocket.last;
    page.dispatchEvent(new Event('online'));
    expect(FakeSocket.last).not.toBe(before);
    room.close();
  });
});
