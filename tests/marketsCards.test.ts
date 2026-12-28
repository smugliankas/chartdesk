import { describe, expect, it } from 'vitest';
import { miniCandles } from '../src/mobile/markets';

const bar = (time: number, open: number, high: number, low: number, close: number) => ({ time, open, high, low, close, volume: 0 });

describe('miniCandles (a Markets card’s picture)', () => {
  it('lays the bars out one slot each, prices from the highest high to the lowest low, 2 px clear', () => {
    // A 40 × 24 box, 4 slots of 10 px; prices 100…110 over 20 px (2 to 22).
    const { candles, width } = miniCandles([bar(1, 102, 110, 100, 108), bar(2, 108, 109, 104, 105)], 40, 24, 4);
    expect(width).toBe(6); // 62% of a slot, at most 6 px
    expect(candles).toHaveLength(2);
    // Fewer bars than slots: the latest at the right edge.
    expect(candles.map((c) => c.x)).toEqual([25, 35]);
    const [up, down] = candles;
    expect(up.up).toBe(true);
    expect(up.high).toBeCloseTo(2);
    expect(up.low).toBeCloseTo(22);
    expect(up.top).toBeCloseTo(2 + (2 / 10) * 20); // 108
    expect(up.bottom).toBeCloseTo(2 + (8 / 10) * 20); // 102
    expect(down.up).toBe(false);
    expect(down.top).toBeCloseTo(2 + (2 / 10) * 20); // 108
    expect(down.bottom).toBeCloseTo(2 + (5 / 10) * 20); // 105
  });

  it('keeps only the last bars that fit, and gives a flat bar a body 1 px tall', () => {
    const bars = Array.from({ length: 10 }, (_, i) => bar(i, 100 + i, 101 + i, 99 + i, 100 + i));
    const { candles } = miniCandles(bars, 30, 20, 3);
    expect(candles).toHaveLength(3);
    expect(candles.every((c) => c.bottom - c.top >= 1)).toBe(true);
    expect(candles.map((c) => c.x)).toEqual([5, 15, 25]);
  });

  it('draws nothing without bars', () => {
    expect(miniCandles([], 140, 50).candles).toEqual([]);
  });
});
