import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { liveSocket } from '../src/providers/socket';
import { onWake } from '../src/providers/wake';

/** A WebSocket stand-in that records every one made. */
class FakeSocket {
  static made: FakeSocket[] = [];
  static readonly OPEN = 1;
  readyState = 0;
  closed = false;
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  constructor(readonly url: string) {
    FakeSocket.made.push(this);
  }
  send(): void {}
  close(): void {
    this.closed = true;
  }
}

describe('wake from sleep', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    FakeSocket.made = [];
    vi.stubGlobal('WebSocket', FakeSocket);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('is seen as a jump of the clock between two timer ticks, not as steady time', () => {
    const fn = vi.fn();
    const stop = onWake(fn);
    vi.advanceTimersByTime(60_000); // a minute awake: ticks every 5 s, no jump
    expect(fn).not.toHaveBeenCalled();
    vi.setSystemTime(Date.now() + 10 * 60_000); // ten minutes asleep: timers stood still
    vi.advanceTimersByTime(5_000);
    expect(fn).toHaveBeenCalledTimes(1);
    stop();
  });

  it('makes a live socket drop its old connection and open a new one at once', () => {
    const got: unknown[] = [];
    const stop = liveSocket('wss://example.test/ws', { onMessage: (d) => got.push(d) });
    expect(FakeSocket.made).toHaveLength(1);
    const old = FakeSocket.made[0];

    vi.setSystemTime(Date.now() + 10 * 60_000);
    vi.advanceTimersByTime(5_000);

    expect(old.closed).toBe(true);
    expect(FakeSocket.made).toHaveLength(2);
    // A late message from the old connection is not passed on; the new one's is.
    expect(old.onmessage).toBeNull();
    FakeSocket.made[1].onmessage?.({ data: '{"p":1}' });
    expect(got).toEqual([{ p: 1 }]);

    stop();
    vi.setSystemTime(Date.now() + 10 * 60_000);
    vi.advanceTimersByTime(5_000);
    expect(FakeSocket.made).toHaveLength(2); // stopped: no new connection
  });
});
