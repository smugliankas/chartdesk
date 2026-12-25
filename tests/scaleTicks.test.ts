import { describe, expect, it } from 'vitest';
import { boldWeight, priceMarks, priceTickSpan, tickTypeOf, timeLabelWidth, timeMarks } from '../src/chart/scaleTicks';

describe('price scale labels, as lightweight-charts picks them', () => {
  it('divides 100 down by 2, 2.5 and 2 while a label still has 30 px (12 px text)', () => {
    // 0..100 over 500 px: a label needs ceil(12 × 2.5) = 30 px, so at most 6 apart; 10 is the first step under it.
    expect(priceTickSpan(100, 0, 500, 12, 100)).toBe(10);
    // Over 100 px at most 30 apart: 100 / 2 = 50 can't be halved again (25 < 30), but the
    // third way of dividing, 100 / 2.5 = 40, is smaller, and the smallest of the three wins.
    expect(priceTickSpan(100, 0, 100, 12, 100)).toBe(40);
  });

  it('goes below 1 by 0.5, 0.2, 0.1 for prices with decimals', () => {
    // 0..2 over 600 px: at most 0.1 apart.
    expect(priceTickSpan(2, 0, 600, 12, 100)).toBeCloseTo(0.1, 10);
  });

  it('places marks at whole steps from the top down, only inside the scale', () => {
    // A linear scale 0..100 over 501 px (y = 500 − 5 × price).
    const marks = priceMarks({
      height: 501,
      fontSize: 12,
      base: 100,
      log: false,
      valueAt: (y) => (500 - y) / 5,
      yOf: (v) => 500 - v * 5,
    });
    expect(marks.map((m) => m.value)).toEqual([100, 90, 80, 70, 60, 50, 40, 30, 20, 10]);
    expect(marks[0].y).toBe(0);
  });
});

describe('time scale labels, as lightweight-charts picks them', () => {
  it('keeps the strongest marks, then weaker ones where a label fits between', () => {
    // Days (50) every 4 bars, hours (30) between.
    const weights = [50, 30, 30, 30, 50, 30, 30, 30, 50];
    // A label 3 bars wide: only the days.
    expect(timeMarks(weights, 10, 30)).toEqual([0, 4, 8]);
    // 2 bars wide: an hour fits between each pair of days.
    expect(timeMarks(weights, 10, 20)).toEqual([0, 2, 4, 6, 8]);
  });

  it('reckons a label (fontSize + 4) × 5 px wide', () => {
    expect(timeLabelWidth(12)).toBe(80);
  });

  it('makes the strongest shown labels bold, hours counting as one', () => {
    expect(boldWeight([50, 30, 30])).toBe(50);
    expect(boldWeight([33, 31, 30])).toBe(30);
    expect(boldWeight([22, 21])).toBe(22);
  });

  it('formats years, months, days and times by weight', () => {
    expect([70, 60, 50, 33, 20].map(tickTypeOf)).toEqual([0, 1, 2, 3, 3]);
  });
});
