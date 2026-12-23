import { describe, expect, it } from 'vitest';
import { barsByClock, coversClock } from '../src/layout/replayFollow';
import type { Candle } from '../src/types';

const H = 3600;
const bar = (time: number, open: number, high: number, low: number, close: number, volume = 1): Candle => ({ time, open, high, low, close, volume });

// Four 1h bars from 00:00 and the 15m bars of 01:00–02:00.
const hours = [bar(0, 10, 12, 9, 11), bar(H, 11, 15, 8, 14), bar(2 * H, 14, 16, 13, 15), bar(3 * H, 15, 17, 14, 16)];
const quarters = [bar(H, 11, 12, 10, 11.5, 2), bar(H + 900, 11.5, 15, 11, 14.5, 3), bar(H + 1800, 14.5, 14.6, 8, 9, 4), bar(H + 2700, 9, 14, 9, 14, 5)];

describe('barsByClock', () => {
  it('shows only the bars closed by the clock', () => {
    expect(barsByClock(hours, '1h', 2 * H).map((c) => c.time)).toEqual([0, H]);
    expect(barsByClock(hours, '1h', 2 * H - 1).map((c) => c.time)).toEqual([0]);
    expect(barsByClock(hours, '1h', 0)).toEqual([]);
  });

  it('builds the forming bar from the replay’s shorter bars, up to the clock only', () => {
    // At 01:30 two 15m bars have closed: the 1h bar of 01:00 is their open, high, low, close.
    const at = barsByClock(hours, '1h', H + 1800, quarters.slice(0, 2));
    expect(at).toHaveLength(2);
    expect(at[1]).toEqual({ time: H, open: 11, high: 15, low: 10, close: 14.5, volume: 5 });
    // A bar given past the clock does not count.
    expect(barsByClock(hours, '1h', H + 1800, quarters)[1]).toEqual(at[1]);
    // No shorter bars of that hour yet: nothing forming.
    expect(barsByClock(hours, '1h', H, quarters.slice(0, 0))).toHaveLength(1);
  });

  it('leaves the forming bar out without shorter bars', () => {
    expect(barsByClock(hours, '1h', H + 1800)).toHaveLength(1);
  });

  it('knows when older bars are needed to reach the clock', () => {
    expect(coversClock(hours, '1h', H)).toBe(true);
    expect(coversClock(hours.slice(2), '1h', H)).toBe(false);
    expect(coversClock([], '1h', H)).toBe(false);
  });
});
