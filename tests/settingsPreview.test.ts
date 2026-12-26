import { describe, expect, it } from 'vitest';
import { niceTicks, previewBars } from '../src/ui/settingsPreview';

describe('previewBars', () => {
  it('makes the same bars on every call', () => {
    expect(previewBars(26)).toEqual(previewBars(26));
    expect(previewBars(26)).toHaveLength(26);
  });

  it('gives real bars: each opens at the last close, highs and lows around the body, some volume', () => {
    const bars = previewBars(40);
    bars.forEach((b, i) => {
      if (i) expect(b.open).toBe(bars[i - 1].close);
      expect(b.high).toBeGreaterThanOrEqual(Math.max(b.open, b.close));
      expect(b.low).toBeLessThanOrEqual(Math.min(b.open, b.close));
      expect(b.volume).toBeGreaterThan(0);
    });
    // Both kinds of candle, so both colors show.
    expect(bars.some((b) => b.close > b.open)).toBe(true);
    expect(bars.some((b) => b.close < b.open)).toBe(true);
  });
});

describe('niceTicks', () => {
  it('picks round steps of 1, 2, 2.5 or 5 times a power of ten', () => {
    expect(niceTicks(91_000, 97_000, 3)).toEqual([92_000, 94_000, 96_000]);
    expect(niceTicks(0, 10, 4)).toEqual([0, 2.5, 5, 7.5, 10]);
    expect(niceTicks(0.1, 0.5, 4)).toEqual([0.1, 0.2, 0.3, 0.4, 0.5]);
  });

  it('gives nothing for an empty range', () => {
    expect(niceTicks(5, 5, 4)).toEqual([]);
    expect(niceTicks(5, 1, 4)).toEqual([]);
  });
});
