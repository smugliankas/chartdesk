import { describe, expect, it } from 'vitest';
import { changeOver, closesSince, priceAt, rankMovers, sparkPoints } from '../src/search/changes';
import type { Candle } from '../src/types';

const H = 3600;
/** Hourly bars from `start` (seconds) with these opens; each closes at the next one's open. */
function hourly(start: number, opens: number[], lastClose: number): Candle[] {
  return opens.map((open, i) => {
    const close = opens[i + 1] ?? lastClose;
    return { time: start + i * H, open, high: Math.max(open, close), low: Math.min(open, close), close };
  });
}

describe('search: changes over a window', () => {
  it('reads the price at a moment: the open of the bar it falls in, the last close in a gap', () => {
    const bars = hourly(10 * H, [100, 102, 104], 106);
    expect(priceAt(bars, 10 * H + 1800, H)).toBe(100);
    expect(priceAt(bars, 11 * H, H)).toBe(102);
    expect(priceAt(bars, 20 * H, H)).toBe(106); // after the last bar (a weekend): its close
    expect(priceAt(bars, 9 * H, H)).toBeNull(); // before the first bar
  });

  it('works out a change by hand: 24 hourly bars from 100 rising by 1 an hour, now 125', () => {
    const start = 1_000 * H;
    const bars = hourly(start, Array.from({ length: 25 }, (_, i) => 100 + i), 125);
    const now = start + 25 * H; // the last bar has just closed at 125
    // An hour ago the price was 124: +0.806…%.
    expect(changeOver(bars, '1h', '1h', now)).toBeCloseTo((125 / 124 - 1) * 100, 6);
    // Four hours ago 121; a day ago 101.
    expect(changeOver(bars, '1h', '4h', now)).toBeCloseTo((125 / 121 - 1) * 100, 6);
    expect(changeOver(bars, '1h', '24h', now)).toBeCloseTo((125 / 101 - 1) * 100, 6);
    // A live price given beats the last close.
    expect(changeOver(bars, '1h', '24h', now, 202)).toBeCloseTo(100, 6);
    // A week is more than these bars reach.
    expect(changeOver(bars, '1h', '7d', now)).toBeNull();
    expect(changeOver([], '1h', '1h', now)).toBeNull();
  });

  it('ranks gainers by the largest rise and losers by the largest fall, leaving out unknowns and the other side', () => {
    const list = [
      { s: 'A', change: 1.5 },
      { s: 'B', change: -3 },
      { s: 'C', change: null },
      { s: 'D', change: 4 },
      { s: 'E', change: -0.5 },
      { s: 'F', change: 1.5 },
      { s: 'G', change: 0 },
    ];
    expect(rankMovers(list, 'gainers', 10).map((e) => e.s)).toEqual(['D', 'A', 'F']);
    expect(rankMovers(list, 'losers', 10).map((e) => e.s)).toEqual(['B', 'E']);
    expect(rankMovers(list, 'gainers', 1).map((e) => e.s)).toEqual(['D']);
  });

  it('draws a sparkline from the closes since a moment', () => {
    const bars = hourly(0, [1, 2, 3, 4], 5);
    expect(closesSince(bars, 2 * H)).toEqual([4, 5]);
    expect(sparkPoints([1, 3, 2], 100, 10)).toBe('0.0,9.0 50.0,1.0 100.0,5.0');
    expect(sparkPoints([1], 100, 10)).toBe('');
  });
});
