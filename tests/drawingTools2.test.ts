import { describe, expect, it } from 'vitest';
import { handlesOf, handlesOnScreen, insidePolygon, moveHandle, moveWhole } from '../src/drawings/geometry';
import { fibTimeIndexes, labelAbove, patternLabels, patternRatios, pitchforkLines, pitchforkOrigin, regressionTrend, rotatedCorners } from '../src/drawings/group2';
import {
  fibChoices,
  fibDefaultLevels,
  hasLevels,
  hasTrendLineOption,
  isMultiPointType,
  isTwoPointType,
  POINT_COUNTS,
  styleSupport,
  type Drawing,
  type Ellipse,
  type FibChannel,
  type RegressionTrend,
  type Triangle,
} from '../src/drawings/model';
import type { Candle } from '../src/types';

// The group 2 drawing tools: pitchfork, regression trend, Fibonacci channel and time, shapes,
// Elliott waves and harmonic patterns. Every number below is worked out by hand.

describe('pitchfork', () => {
  const a = { x: 0, y: 100 };
  const b = { x: 10, y: 0 };
  const c = { x: 10, y: 40 };

  it('starts its median at A, halfway up A–B (Schiff), or halfway along A–B (modified Schiff)', () => {
    expect(pitchforkOrigin('original', { x: 0, y: 0 }, { x: 10, y: 20 })).toEqual({ x: 0, y: 0 });
    expect(pitchforkOrigin('schiff', { x: 0, y: 0 }, { x: 10, y: 20 })).toEqual({ x: 0, y: 10 });
    expect(pitchforkOrigin('modified', { x: 0, y: 0 }, { x: 10, y: 20 })).toEqual({ x: 5, y: 10 });
  });

  it('runs the median through the middle of B–C and each level parallel to it', () => {
    const lines = pitchforkLines('original', a, b, c, [0.5, 1])!;
    // The middle of B–C is (10, 20): the median's way is (10, −80) from A.
    expect(lines[0]).toEqual({ level: 0, side: 0, from: a, dir: { x: 10, y: -80 } });
    const from = (level: number, side: number) => lines.find((l) => l.level === level && l.side === side)!.from;
    expect(from(1, 1)).toEqual(b);
    expect(from(1, -1)).toEqual(c);
    expect(from(0.5, 1)).toEqual({ x: 10, y: 10 });
    expect(from(0.5, -1)).toEqual({ x: 10, y: 30 });
    expect(lines.every((l) => l.dir.x === 10 && l.dir.y === -80)).toBe(true);
  });

  it('has no lines when the median has no length', () => {
    expect(pitchforkLines('original', { x: 10, y: 20 }, b, c, [1])).toBeNull();
  });
});

describe('regression trend', () => {
  const candles: Candle[] = [1, 3, 2, 4].map((close, i) => ({ time: i * 60, open: close, high: close, low: close, close }));

  it('fits the closes by least squares, with their spread around the line', () => {
    // x 0..3, mean 1.5; y mean 2.5; Sxy 4, Sxx 5: slope 0.8, the line from 1.3 to 3.7.
    // Residuals −0.3, 0.9, −0.9, 0.3: deviation √(1.8 / 4).
    const r = regressionTrend(candles, 0, 180)!;
    expect(r.from).toBe(0);
    expect(r.to).toBe(3);
    expect(r.start).toBeCloseTo(1.3);
    expect(r.end).toBeCloseTo(3.7);
    expect(r.dev).toBeCloseTo(Math.sqrt(0.45));
  });

  it('takes the bars between its times either way round, and needs two', () => {
    // Bars 1..3, closes 3, 2, 4: slope 0.5, from 2.5 to 3.5.
    const r = regressionTrend(candles, 180, 60)!;
    expect([r.from, r.to]).toEqual([1, 3]);
    expect(r.start).toBeCloseTo(2.5);
    expect(r.end).toBeCloseTo(3.5);
    expect(regressionTrend(candles, 60, 60)).toBeNull();
    expect(regressionTrend(candles, 600, 900)).toBeNull();
  });

  it('has its handles on the line’s ends', () => {
    const d: RegressionTrend = { id: 'r', type: 'regression', color: '#fff', p1: { time: 0, price: 50 }, p2: { time: 180, price: 50 } };
    const cc = { midTime: (x: number, y: number) => (x + y) / 2, timeToX: (t: number) => t, priceToY: (p: number) => p, candlesView: () => candles };
    const hs = handlesOnScreen(d, cc);
    expect(hs.map((h) => h.part)).toEqual(['p1', 'p2']);
    expect(hs[0].y).toBeCloseTo(1.3);
    expect(hs[1].y).toBeCloseTo(3.7);
  });
});

describe('Fibonacci time and channel', () => {
  it('puts the time lines at the levels times the span of bars', () => {
    expect(fibTimeIndexes(10, 4, [0, 1, 2, 3, 5]).map((x) => x.index)).toEqual([10, 14, 18, 22, 30]);
    expect(fibTimeIndexes(10, 4, [0.618]).map((x) => x.index)[0]).toBeCloseTo(12.472);
  });

  it('offers each kind its own levels, and a trend line only to the ones with points to join', () => {
    expect(fibChoices('fibtime')).toContain(13);
    expect(fibDefaultLevels('fibtime')).toContain(89);
    expect(fibChoices('fibtimeext')).toContain(1.382);
    expect(fibChoices('fibchannel')).toContain(4.236);
    expect(fibDefaultLevels('pitchfork')).toEqual([0.5, 1]);
    expect(hasTrendLineOption('fibtime')).toBe(true);
    expect(hasTrendLineOption('fibchannel')).toBe(false);
    expect(hasTrendLineOption('pitchfork')).toBe(false);
  });

  it('moves a Fibonacci channel’s width from its level-1 handles', () => {
    const d: FibChannel = { id: 'f', type: 'fibchannel', color: '#fff', p1: { time: 0, price: 100 }, p2: { time: 60, price: 110 }, offset: 10 };
    expect(handlesOf(d).map((h) => h.part)).toEqual(['p1', 'p2', 'c1', 'c2']);
    expect((moveHandle(d, 'c2', { time: 60, price: 130 }) as FibChannel).offset).toBe(20);
  });
});

describe('shapes', () => {
  it('keeps a rotated rectangle square to its first side, on the third point’s side', () => {
    expect(rotatedCorners({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 3, y: 5 })).toEqual([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 5 }, { x: 0, y: 5 }]);
    const below = rotatedCorners({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 3, y: -4 })!;
    expect(below[2]).toEqual({ x: 10, y: -4 });
    expect(rotatedCorners({ x: 1, y: 1 }, { x: 1, y: 1 }, { x: 3, y: 4 })).toBeNull();
  });

  it('reshapes an ellipse from the middle of each side of its box', () => {
    const d: Ellipse = { id: 'e', type: 'ellipse', color: '#fff', p1: { time: 0, price: 10 }, p2: { time: 100, price: 20 } };
    expect(handlesOf(d).map((h) => h.part)).toEqual(['side1', 'side2', 'side3', 'side4']);
    expect(moveHandle(d, 'side4', { time: 50, price: 30 })).toEqual({ ...d, p2: { time: 100, price: 30 } });
    expect(moveHandle(d, 'side1', { time: -20, price: 99 })).toEqual({ ...d, p1: { time: -20, price: 10 } });
  });

  it('moves a triangle as a whole and point by point', () => {
    const d: Triangle = { id: 't', type: 'triangle', color: '#fff', points: [{ time: 0, price: 1 }, { time: 10, price: 3 }, { time: 20, price: 1 }] };
    expect((moveWhole(d, (t) => t + 5, 1) as Triangle).points).toEqual([{ time: 5, price: 2 }, { time: 15, price: 4 }, { time: 25, price: 2 }]);
    expect((moveHandle(d, 'n1', { time: 12, price: 9 }) as Triangle).points[1]).toEqual({ time: 12, price: 9 });
  });

  it('tells a point inside a polygon from one outside', () => {
    const tri = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 }];
    expect(insidePolygon(2, 2, tri)).toBe(true);
    expect(insidePolygon(8, 8, tri)).toBe(false);
  });
});

describe('waves and harmonic patterns', () => {
  it('labels the points, the waves’ start left bare', () => {
    expect(patternLabels('elliottimpulse')).toEqual(['', '1', '2', '3', '4', '5']);
    expect(patternLabels('elliottcorrection')).toEqual(['', 'A', 'B', 'C']);
    expect(patternLabels('xabcd')).toEqual(['X', 'A', 'B', 'C', 'D']);
    expect(POINT_COUNTS.elliottimpulse).toBe(6);
    expect(POINT_COUNTS.xabcd).toBe(5);
    expect(POINT_COUNTS.abcd).toBe(4);
  });

  it('writes a label above a top and below a bottom', () => {
    expect(labelAbove([1, 5, 2], 1)).toBe(true);
    expect(labelAbove([1, 5, 2], 0)).toBe(false);
    expect(labelAbove([1, 5, 2], 2)).toBe(false);
    expect(labelAbove([7, 5, 2], 0)).toBe(true);
  });

  it('works out the legs’ ratios as TradingView writes them', () => {
    // X 100, A 200, B 150, C 180, D 110: XA 100, AB 50, BC 30, CD 70, AD 90.
    expect(patternRatios('xabcd', [100, 200, 150, 180, 110])).toEqual([
      { from: 0, to: 2, ratio: 0.5 },
      { from: 1, to: 3, ratio: 0.6 },
      { from: 2, to: 4, ratio: 70 / 30 },
      { from: 0, to: 4, ratio: 0.9 },
    ]);
    // A 100, B 50, C 80, D 20: AB 50, BC 30, CD 60.
    expect(patternRatios('abcd', [100, 50, 80, 20])).toEqual([
      { from: 0, to: 2, ratio: 0.6 },
      { from: 1, to: 3, ratio: 2 },
    ]);
    // Being drawn: only the legs there are; a leg of no height gives none.
    expect(patternRatios('xabcd', [100, 200, 150])).toEqual([{ from: 0, to: 2, ratio: 0.5 }]);
    expect(patternRatios('abcd', [100, 100, 80])).toEqual([]);
  });
});

describe('the tools’ kinds', () => {
  it('places each kind the right way, with the style controls it uses', () => {
    for (const t of ['regression', 'fibtime', 'circle', 'ellipse'] as const) expect(isTwoPointType(t)).toBe(true);
    for (const t of ['pitchfork', 'fibtimeext', 'triangle', 'rotrect', 'elliottimpulse', 'elliottcorrection', 'xabcd', 'abcd'] as const) expect(isMultiPointType(t)).toBe(true);
    expect(isMultiPointType('fibchannel')).toBe(false); // placed like the parallel channel
    expect(styleSupport('pitchfork')).toMatchObject({ fib: true, fill: true });
    expect(styleSupport('circle')).toMatchObject({ fill: true, line: true });
    expect(styleSupport('xabcd')).toMatchObject({ font: true, fill: false });
    expect(hasLevels({ type: 'pitchfork' } as Drawing)).toBe(true);
    expect(hasLevels({ type: 'regression' } as Drawing)).toBe(false);
  });
});
