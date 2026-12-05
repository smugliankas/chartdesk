import { describe, expect, it } from 'vitest';
import { indicatorTitle, newIndicator } from '../src/indicators/model';
import { volumeProfile } from '../src/indicators/volumeProfile';
import type { Candle } from '../src/types';

const c = (open: number, high: number, low: number, close: number, volume?: number, time = 0): Candle => ({ time, open, high, low, close, volume });

describe('volume profile', () => {
  // An up bar over 0–10 and a down bar over 5–10, in two rows: 0–5 and 5–10.
  const bars = [c(1, 10, 0, 9, 100), c(9, 10, 5, 6, 50)];

  it("spreads each bar's volume over the rows its range covers, up and down apart", () => {
    const p = volumeProfile(bars, 0, 1, 2, 70)!;
    expect(p.rows).toEqual([
      { low: 0, high: 5, up: 50, down: 0 },
      { low: 5, high: 10, up: 50, down: 50 },
    ]);
    expect(p.poc).toBe(1);
    expect(p.max).toBe(100);
  });

  it('grows the value area from the point of control until it holds its share', () => {
    // 70% of 150 is 105: the POC row's 100 is not enough, the row under it is taken too.
    expect(volumeProfile(bars, 0, 1, 2, 70)).toMatchObject({ vaLow: 0, vaHigh: 1 });
    // 60% is 90: the POC row alone.
    expect(volumeProfile(bars, 0, 1, 2, 60)).toMatchObject({ vaLow: 1, vaHigh: 1 });
  });

  it('takes the side with more volume first', () => {
    // Rows of 1: 0–1 (10), 1–2 (30), 2–3 (100, the POC), 3–4 (20), 4–5 (40).
    const steps = [c(0, 1, 0, 1, 10), c(1, 2, 1, 2, 30), c(2, 3, 2, 3, 100), c(3, 4, 3, 4, 20), c(4, 5, 4, 5, 40)];
    // 50% of 200 is 100: the POC alone. 70% is 140: then 1–2 (30 beats 20), then 3–4 (20 beats 10).
    expect(volumeProfile(steps, 0, 4, 5, 50)).toMatchObject({ poc: 2, vaLow: 2, vaHigh: 2 });
    expect(volumeProfile(steps, 0, 4, 5, 70)).toMatchObject({ poc: 2, vaLow: 1, vaHigh: 3 });
  });

  it('uses only the bars asked for (the ones on screen), whatever part of a bar the edges cut', () => {
    const p = volumeProfile([c(100, 200, 100, 200, 999), ...bars], 0.6, 7.5, 2, 70)!;
    expect(p.rows[0].low).toBe(0);
    expect(p.rows[1].high).toBe(10);
    expect(p.rows[1].up + p.rows[1].down).toBe(100);
  });

  it('puts a bar without a range in one row, and has nothing without volume or bars', () => {
    expect(volumeProfile([c(5, 5, 5, 5, 10)], 0, 0, 24, 70)?.rows.filter((r) => r.up > 0)).toHaveLength(1);
    expect(volumeProfile([c(1, 2, 0, 1), c(1, 2, 0, 1, 0)], 0, 1, 24, 70)).toBeNull();
    expect(volumeProfile([], 0, 10, 24, 70)).toBeNull();
    expect(volumeProfile(bars, 5, 9, 24, 70)).toBeNull();
  });

  it("starts like TradingView's: 24 rows, a 70% value area, 30% of the chart's width", () => {
    const vp = newIndicator('vp', [], 'v');
    expect(indicatorTitle(vp)).toBe('VRVP 24 70 30');
    expect([vp.color, vp.color2, vp.color3]).toEqual(['#2962ff', '#fbc02d', '#ff5252']);
  });
});
