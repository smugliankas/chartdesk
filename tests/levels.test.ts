import { describe, expect, it } from 'vitest';
import { extremeBars, levelSegments, nextPeriodStart, periodBarsBehind, periodShownOn, segmentAt } from '../src/indicators/levels';
import { loadIndicators, newIndicator } from '../src/indicators/model';
import type { Candle } from '../src/types';

const DAY = 86400;
const bar = (time: number, high: number, low: number): Candle => ({ time, open: low, high, low, close: high });
const utc = (y: number, m: number, d: number, h = 0) => Date.UTC(y, m - 1, d, h) / 1000;

describe('previous day/week/month high and low', () => {
  const days = [bar(0, 110, 90), bar(DAY, 120, 100), bar(2 * DAY, 130, 105), bar(3 * DAY, 125, 95)];

  it("gives each period the high and low of the one before it, up to the chart's last bar", () => {
    // The chart is on the third day: its levels are the second day's; the fourth day hasn't come.
    const s = levelSegments(days, 2 * DAY + 3600);
    expect(s).toEqual([
      { from: DAY, to: 2 * DAY, prev: 0, high: 110, low: 90 },
      { from: 2 * DAY, prev: DAY, high: 120, low: 100 },
    ]);
    // The running day's own bar (still forming, in a replay the future) is never used.
    expect(s.some((x) => x.high === 130)).toBe(false);
  });

  it('finds the chart bars that made the high and the low', () => {
    const H = 3600;
    const hours = [bar(DAY - H, 999, 1), bar(DAY, 112, 95), bar(DAY + H, 118, 90), bar(DAY + 2 * H, 118, 93), bar(2 * DAY, 999, 1)];
    // Only the bars of that day count; of two equal highs, the first.
    expect(extremeBars(hours, DAY, 2 * DAY)).toEqual({ highAt: DAY + H, lowAt: DAY + H });
    expect(extremeBars(hours, 5 * DAY, 6 * DAY)).toEqual({ highAt: undefined, lowAt: undefined });
  });

  it('has nothing before the second period', () => {
    expect(levelSegments(days, 3600)).toEqual([]);
    expect(levelSegments([], 10 * DAY)).toEqual([]);
  });

  it('finds the levels in effect at a bar', () => {
    const s = levelSegments(days, 10 * DAY);
    expect(segmentAt(s, DAY - 1)).toBeUndefined();
    expect(segmentAt(s, DAY)?.high).toBe(110);
    expect(segmentAt(s, 2 * DAY + 5)?.high).toBe(120);
    expect(segmentAt(s, 99 * DAY)?.high).toBe(130);
  });

  it('shows a period only on shorter bars', () => {
    expect(periodShownOn('day', 3600)).toBe(true);
    expect(periodShownOn('day', DAY)).toBe(false);
    expect(periodShownOn('week', DAY)).toBe(true);
    expect(periodShownOn('month', 7 * DAY)).toBe(true);
    expect(periodShownOn('month', 30 * DAY)).toBe(false);
  });

  it('knows when the next period starts, at the source’s own hour', () => {
    expect(nextPeriodStart('day', utc(2026, 12, 4, 21))).toBe(utc(2026, 12, 5, 21));
    expect(nextPeriodStart('week', utc(2026, 11, 30))).toBe(utc(2026, 12, 7));
    expect(nextPeriodStart('month', utc(2026, 2, 1))).toBe(utc(2026, 3, 1));
    expect(nextPeriodStart('month', utc(2026, 12, 1))).toBe(utc(2027, 1, 1));
    // A broker whose March starts at 21:00 UTC on 28 February starts April on 31 March, 21:00.
    expect(nextPeriodStart('month', utc(2026, 2, 28, 21))).toBe(utc(2026, 3, 31, 21));
  });

  it('asks for the bars again once the chart is in a period they lack', () => {
    const months = [bar(utc(2026, 11, 1), 1, 0), bar(utc(2026, 12, 1), 1, 0)];
    // Late in December the bars are still current (no fetching again every minute)…
    expect(periodBarsBehind('month', months, utc(2026, 12, 31, 23))).toBe(false);
    // …and on 1 January they are behind.
    expect(periodBarsBehind('month', months, utc(2027, 1, 1))).toBe(true);
    expect(periodBarsBehind('day', days, 3 * DAY + 3600)).toBe(false);
    expect(periodBarsBehind('day', days, 4 * DAY)).toBe(true);
    expect(periodBarsBehind('day', [], 4 * DAY)).toBe(false);
  });

  it('starts with the day and week on, dashed, and survives saving', () => {
    const c = newIndicator('levels', [], 'x');
    expect(c.levels?.filter((l) => l.on).map((l) => l.period)).toEqual(['day', 'week']);
    expect(c.lineStyle).toBe('dashed');
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } as Storage;
    storage.setItem('chartdesk:indicators', JSON.stringify([c]));
    expect(loadIndicators(storage)).toEqual([c]);
  });
});
