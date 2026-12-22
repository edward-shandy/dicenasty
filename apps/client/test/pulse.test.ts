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
  close(): void {}
  say(data: string): void {
    this.dispatchEvent(Object.assign(new Event('message'), { data }));
  }
}

describe('ping', () => {
  let now = 0;
  beforeEach(() => {
    now = 1_000;
    vi.stubGlobal('WebSocket', FakeSocket);
    vi.stubGlobal('location', { href: 'http://localhost/' });
    vi.stubGlobal('sessionStorage', { getItem: () => 'me', setItem: () => {} });
    vi.spyOn(performance, 'now').mockImplementation(() => now);
  });
  afterEach(() => {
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
    vi.useFakeTimers();
    const room = new OnlineRoom('ABCD', 'Host');
    room.probe();
    FakeSocket.last.say(PONG);
    FakeSocket.last.dispatchEvent(Object.assign(new Event('close'), { code: 1006 }));
    expect(room.ping).toBeNull();
    room.close();
    vi.useRealTimers();
  });
});
