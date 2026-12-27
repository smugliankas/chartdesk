import { describe, expect, it } from 'vitest';
import { dayChange, signedPercent } from '../src/mobile/quote';
import type { Candle } from '../src/types';

const HOUR = 3600;
const bars = (closes: number[], step: number): Candle[] =>
  closes.map((close, i) => ({ time: 1_000_000 + i * step, open: close, high: close, low: close, close }));

describe('the phone header’s day change', () => {
  it('compares the last close with the close of the bar that started 24 hours before the last one', () => {
    // 26 hourly bars: bar 1 starts exactly 24 h before bar 25 (the last).
    const closes = Array.from({ length: 26 }, (_, i) => 100 + i);
    closes[1] = 80;
    closes[25] = 100;
    expect(dayChange(bars(closes, HOUR), HOUR)).toBeCloseTo(25, 10); // 80 → 100
  });

  it('on a timeframe that doesn’t divide the day, takes the last bar started by then', () => {
    // 7h bars: 24 h before the last (time 4·7 = 28 h) is 4 h, in bar 0 (0–7 h).
    expect(dayChange(bars([50, 60, 70, 80, 40], 7 * HOUR), 7 * HOUR)).toBeCloseTo(-20, 10); // 50 → 40
  });

  it('on a daily or longer chart, compares with the bar before', () => {
    expect(dayChange(bars([10, 20, 15], 86_400), 86_400)).toBeCloseTo(-25, 10);
    expect(dayChange(bars([10, 20, 30], 7 * 86_400), 7 * 86_400)).toBeCloseTo(50, 10);
  });

  it('says nothing without a day of bars or with a zero close', () => {
    expect(dayChange(bars(Array(24).fill(1), HOUR), HOUR)).toBeNull(); // 23 h only
    expect(dayChange(bars([5], 86_400), 86_400)).toBeNull();
    expect(dayChange([], HOUR)).toBeNull();
    expect(dayChange(bars([0, 5], 86_400), 86_400)).toBeNull();
  });

  it('is written with its sign and two decimals', () => {
    expect(signedPercent(1.2)).toBe('+1.20%');
    expect(signedPercent(0)).toBe('+0.00%');
    expect(signedPercent(-3.456)).toBe('−3.46%');
  });
});
