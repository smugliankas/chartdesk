import { describe, expect, it } from 'vitest';
import { moveHandle, moveWhole, handlesOf } from '../src/drawings/geometry';
import { isTwoPointType, styleSupport, type VolumeProfileDrawing } from '../src/drawings/model';
import { barsBetween, profileSettings, rangeProfile } from '../src/drawings/rangeProfile';
import type { Candle } from '../src/types';

// Three bars in the range and one after it, worked out by hand below.
const candles: Candle[] = [
  { time: 0, open: 10, high: 12, low: 10, close: 12, volume: 100 }, // up, 10–12
  { time: 60, open: 14, high: 14, low: 12, close: 12, volume: 40 }, // down, 12–14
  { time: 120, open: 11, high: 13, low: 11, close: 13, volume: 60 }, // up, 11–13
  { time: 180, open: 30, high: 40, low: 30, close: 40, volume: 999 }, // after the range
];

const drawing = (p1: number, p2: number, extra: Partial<VolumeProfileDrawing> = {}): VolumeProfileDrawing => ({
  id: 'v',
  type: 'vprofile',
  color: '#ff5252',
  p1: { time: p1, price: 11 },
  p2: { time: p2, price: 13 },
  ...extra,
});

describe('fixed range volume profile', () => {
  it('takes the bars between its two times, either way round', () => {
    expect(barsBetween(candles, 120, 0)).toEqual({ from: 0, to: 2 });
    expect(barsBetween(candles, 30, 150)).toEqual({ from: 1, to: 2 }); // between bars
    expect(barsBetween(candles, 190, 300)).toBeNull(); // after the last bar
    expect(barsBetween([], 0, 100)).toBeNull();
  });

  it('spreads each bar’s volume over the rows it covers', () => {
    // Bars 0–2: low 10, high 14, two rows of 2: 10–12 and 12–14.
    //   bar 0 (up 100, 10–12): all in row 0 → row 0 up 100
    //   bar 1 (down 40, 12–14): all in row 1 → row 1 down 40
    //   bar 2 (up 60, 11–13): half in each → row 0 up 30, row 1 up 30
    // Row 0: 130 (the POC), row 1: 70. Total 200; 70% is 140 > 130, so the value area takes
    // row 1 too.
    const p = rangeProfile(candles, drawing(120, 0, { rows: 2, valueArea: 70 }))!;
    expect(p.rows).toEqual([
      { low: 10, high: 12, up: 130, down: 0 },
      { low: 12, high: 14, up: 30, down: 40 },
    ]);
    expect(p.poc).toBe(0);
    expect(p.max).toBe(130);
    expect([p.vaLow, p.vaHigh]).toEqual([0, 1]);
    // 60% is 120 ≤ 130: the POC's row alone.
    const narrow = rangeProfile(candles, drawing(0, 120, { rows: 2, valueArea: 60 }))!;
    expect([narrow.vaLow, narrow.vaHigh]).toEqual([0, 0]);
  });

  it('has none without bars in its range', () => {
    expect(rangeProfile(candles, drawing(200, 400))).toBeNull();
  });

  it('keeps its settings within their ranges', () => {
    expect(profileSettings(drawing(0, 60))).toMatchObject({ rows: 24, valueArea: 70, widthPct: 30 });
    expect(profileSettings(drawing(0, 60, { rows: 0, valueArea: 250, widthPct: 1 }))).toMatchObject({ rows: 1, valueArea: 100, widthPct: 5 });
    expect(profileSettings(drawing(0, 60, { rows: 99999.4 })).rows).toBe(500);
  });

  it('is drawn, reshaped and moved like the other two-point tools', () => {
    expect(isTwoPointType('vprofile')).toBe(true);
    expect(styleSupport('vprofile')).toMatchObject({ profile: true, color: true, line: true, label: false });
    const d = drawing(0, 120);
    expect(handlesOf(d).map((h) => h.part)).toEqual(['p1', 'p2']);
    expect((moveHandle(d, 'p2', { time: 60, price: 12 }) as VolumeProfileDrawing).p2).toEqual({ time: 60, price: 12 });
    expect((moveWhole(d, (t) => t + 60, 1) as VolumeProfileDrawing).p1).toEqual({ time: 60, price: 12 });
  });
});
