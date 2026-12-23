import { describe, expect, it } from 'vitest';
import { anchoredVwap, firstBarFrom } from '../src/drawings/anchoredVwap';
import { handlesOf, handlesOnScreen, moveHandle, moveWhole } from '../src/drawings/geometry';
import {
  hasInfoOption,
  isOnePointType,
  isStrokeType,
  isTwoPointType,
  styleSupport,
  type AnchoredProfileDrawing,
  type AnchoredVwap,
  type ArrowMark,
  type Callout,
  type Drawing,
  type PathDrawing,
} from '../src/drawings/model';
import { profileTimes, rangeProfile } from '../src/drawings/rangeProfile';
import type { Candle } from '../src/types';

// The group 1 drawing tools: anchored VWAP, path, date and price range, anchored volume profile,
// highlighter, arrow marks, note, callout, price label, and the trend line's info.

describe('anchored VWAP', () => {
  // hlc3 of each bar: 10, 12, 13, 9.
  const candles: Candle[] = [
    { time: 0, open: 10, high: 12, low: 8, close: 10, volume: 1 },
    { time: 60, open: 12, high: 13, low: 11, close: 12, volume: 3 },
    { time: 120, open: 12, high: 15, low: 12, close: 12, volume: 0 }, // no volume: changes nothing
    { time: 180, open: 9, high: 9, low: 9, close: 9, volume: 2 },
  ];

  it('averages hlc3 by volume from the anchor bar, with the standard deviation for the bands', () => {
    const line = anchoredVwap(candles, 60)!;
    expect(line.from).toBe(1);
    // From bar 1: 12 (volume 3), then 12 again (no volume), then (12·3 + 9·2) / 5 = 10.8.
    expect([...line.vwap]).toEqual([12, 12, expect.closeTo(10.8, 10)]);
    // √(Σv·p²/Σv − vwap²) = √((144·3 + 81·2)/5 − 10.8²) = √(118.8 − 116.64) = √2.16.
    expect(line.dev[0]).toBe(0);
    expect(line.dev[2]).toBeCloseTo(Math.sqrt(2.16), 10);
  });

  it('starts at the first bar at or after its time, and has nothing past the last bar or without volume', () => {
    expect(firstBarFrom(candles, 30)).toBe(1);
    expect(anchoredVwap(candles, 30)!.from).toBe(1);
    expect(anchoredVwap(candles, 0)!.vwap[0]).toBe(10);
    expect(anchoredVwap(candles, 999)).toBeNull();
    expect(anchoredVwap(candles.map((c) => ({ ...c, volume: undefined })), 0)).toBeNull();
    // Before the first bar with volume there is no value yet.
    const line = anchoredVwap(candles, 120)!;
    expect(Number.isNaN(line.vwap[0])).toBe(true);
    expect(line.vwap[1]).toBe(9);
  });

  it('has its handle on the first point of its line, whatever price it was placed at', () => {
    const d: AnchoredVwap = { id: 'a', type: 'avwap', color: '#000', p: { time: 60, price: 500 } };
    const cc = { midTime: (a: number, b: number) => (a + b) / 2, timeToX: (t: number) => t, priceToY: (p: number) => p, candlesView: () => candles };
    expect(handlesOnScreen(d, cc)).toEqual([{ part: 'p', x: 60, y: 12 }]);
    // Moved as a whole, its anchor moves; its handle moves its anchor.
    expect((moveWhole(d, (t) => t + 60, 1) as AnchoredVwap).p).toEqual({ time: 120, price: 501 });
    expect((moveHandle(d, 'p', { time: 0, price: 3 }) as AnchoredVwap).p).toEqual({ time: 0, price: 3 });
  });
});

describe('path', () => {
  const path: PathDrawing = {
    id: 'p',
    type: 'path',
    color: '#000',
    points: [
      { time: 0, price: 1 },
      { time: 10, price: 3 },
      { time: 20, price: 2 },
    ],
  };

  it('has a handle on each point, each moving only its own', () => {
    expect(handlesOf(path).map((h) => h.part)).toEqual(['n0', 'n1', 'n2']);
    const moved = moveHandle(path, 'n1', { time: 12, price: 5 }) as PathDrawing;
    expect(moved.points).toEqual([
      { time: 0, price: 1 },
      { time: 12, price: 5 },
      { time: 20, price: 2 },
    ]);
    expect(moveHandle(path, 'n7', { time: 0, price: 0 })).toBe(path);
  });

  it('moves every point when moved as a whole', () => {
    expect((moveWhole(path, (t) => t + 1, 1) as PathDrawing).points.map((p) => [p.time, p.price])).toEqual([
      [1, 2],
      [11, 4],
      [21, 3],
    ]);
  });
});

describe('callout and marks', () => {
  it('a callout has its point and its box, moved apart or together', () => {
    const c: Callout = { id: 'c', type: 'callout', color: '#000', p1: { time: 0, price: 1 }, p2: { time: 5, price: 2 }, text: 'Sweep' };
    expect(handlesOf(c).map((h) => h.part)).toEqual(['p1', 'p2']);
    const box = moveHandle(c, 'p2', { time: 9, price: 4 }) as Callout;
    expect(box.p1).toEqual(c.p1);
    expect(box.p2).toEqual({ time: 9, price: 4 });
    const both = moveWhole(c, (t) => t + 1, 1) as Callout;
    expect([both.p1, both.p2]).toEqual([
      { time: 1, price: 2 },
      { time: 6, price: 3 },
    ]);
  });

  it('arrow marks, notes and price labels have one point', () => {
    for (const type of ['arrowup', 'arrowdown', 'note', 'pricelabel'] as const) {
      const d = { id: 'm', type, color: '#000', p: { time: 3, price: 7 }, text: '' } as Drawing;
      expect(handlesOf(d)).toEqual([{ part: 'p', point: { time: 3, price: 7 } }]);
      expect((moveWhole(d, (t) => t + 2, -1) as ArrowMark).p).toEqual({ time: 5, price: 6 });
    }
  });
});

describe('anchored volume profile', () => {
  const candles: Candle[] = [
    { time: 0, open: 10, high: 12, low: 10, close: 12, volume: 100 },
    { time: 60, open: 14, high: 14, low: 12, close: 12, volume: 40 },
    { time: 120, open: 11, high: 13, low: 11, close: 13, volume: 60 },
  ];
  const d: AnchoredProfileDrawing = { id: 'a', type: 'avprofile', color: '#f00', p: { time: 60, price: 13 }, rows: 2 };

  it('reaches from its anchor to the latest bar, and grows with new bars', () => {
    expect(profileTimes(d)).toEqual({ from: 60, to: Infinity });
    const before = rangeProfile(candles, d)!;
    expect(before.rows.reduce((s, r) => s + r.up + r.down, 0)).toBeCloseTo(100, 10); // bars 2 and 3
    const after = rangeProfile([...candles, { time: 180, open: 13, high: 14, low: 13, close: 14, volume: 50 }], d)!;
    expect(after.rows.reduce((s, r) => s + r.up + r.down, 0)).toBeCloseTo(150, 10);
    expect(rangeProfile(candles, { ...d, p: { time: 999, price: 1 } })).toBeNull();
  });

  it('has the fixed range profile’s settings', () => {
    expect(styleSupport('avprofile')).toEqual(styleSupport('vprofile'));
  });
});

describe('how the new tools are placed and styled', () => {
  it('one click, two clicks, freehand', () => {
    expect(['avwap', 'avprofile', 'pricelabel'].every((t) => isOnePointType(t as 'avwap'))).toBe(true);
    expect(isTwoPointType('dprange')).toBe(true);
    expect(isTwoPointType('callout')).toBe(false); // two clicks, then its text
    expect(isTwoPointType('path')).toBe(false); // any number of clicks
    expect(isStrokeType('highlighter')).toBe(true);
    expect(isStrokeType('path')).toBe(false);
  });

  it('the info option is on lines only; the highlighter has thick widths; arrow marks a fixed text place', () => {
    expect(['trend', 'ray', 'extended', 'arrow'].every((t) => hasInfoOption(t as 'trend'))).toBe(true);
    expect(hasInfoOption('hline')).toBe(false);
    expect(styleSupport('highlighter')).toMatchObject({ thick: true, line: false });
    expect(styleSupport('arrowup')).toMatchObject({ label: true, fixedLabel: true, line: false });
    expect(styleSupport('callout').font).toBe(true);
  });
});
