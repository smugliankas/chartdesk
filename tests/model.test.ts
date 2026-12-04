import { describe, expect, it } from 'vitest';
import {
  FIB_EXT_DEFAULT_LEVELS,
  FIB_LEVELS,
  fibChoices,
  fibExtSpan,
  fibLevelsOf,
  fibPrice,
  fibShowsTrendLine,
  formatDuration,
  isFib,
  isStraightLineType,
  shownOn,
  styleSupport,
  type FibExtension,
  type FibRetracement,
} from '../src/drawings/model';

const fib = { id: 'f', type: 'fib', p1: { time: 0, price: 100 }, p2: { time: 10, price: 200 } } as FibRetracement;

describe('Fibonacci retracement', () => {
  it('puts level 0 at the end point and 1 at the start point', () => {
    expect(fibPrice(fib, 0)).toBe(200);
    expect(fibPrice(fib, 1)).toBe(100);
    expect(fibPrice(fib, 0.5)).toBe(150);
    expect(fibPrice(fib, 0.618)).toBeCloseTo(138.2);
  });

  it('uses the default levels unless the drawing has its own', () => {
    expect(fibLevelsOf(fib)).toBe(FIB_LEVELS);
    expect(fibLevelsOf({ ...fib, levels: [0, 1] })).toEqual([0, 1]);
  });

  it('shows the diagonal line unless it was turned off', () => {
    expect(fibShowsTrendLine(fib)).toBe(true);
    expect(fibShowsTrendLine({ ...fib, trendLine: false })).toBe(false);
  });
});

describe('Fibonacci extension', () => {
  // A move up from 100 to 200, a pullback to 150: the levels are measured from 150.
  const ext = { id: 'e', type: 'fibext', p1: { time: 0, price: 100 }, p2: { time: 100, price: 200 }, p3: { time: 150, price: 150 } } as FibExtension;

  it('puts level 0 at the third point and each level that many moves from it', () => {
    expect(fibPrice(ext, 0)).toBe(150);
    expect(fibPrice(ext, 1)).toBe(250);
    expect(fibPrice(ext, 1.618)).toBeCloseTo(311.8);
    expect(fibPrice(ext, 0.5)).toBe(200);
  });

  it('goes down for a move down', () => {
    const down = { ...ext, p1: { time: 0, price: 200 }, p2: { time: 100, price: 100 }, p3: { time: 150, price: 140 } };
    expect(fibPrice(down, 1)).toBe(40);
    expect(fibPrice(down, 0.618)).toBeCloseTo(78.2);
  });

  it('runs its levels from the third point, as far as the move is long', () => {
    expect(fibExtSpan(ext)).toEqual({ from: 150, to: 250 });
  });

  it('starts with its own levels, chosen from a longer list than the retracement', () => {
    expect(fibLevelsOf(ext)).toBe(FIB_EXT_DEFAULT_LEVELS);
    expect(fibChoices('fibext')).toContain(1.618);
    expect(fibChoices('fibext')).toContain(4.236);
    expect(fibChoices('fib')).toBe(FIB_LEVELS);
    expect(fibShowsTrendLine(ext)).toBe(true);
  });

  it('has the same style controls as the retracement', () => {
    expect(isFib(ext)).toBe(true);
    expect(isFib(fib)).toBe(true);
    expect(styleSupport('fibext')).toEqual(styleSupport('fib'));
  });
});

describe('formatDuration', () => {
  it.each([
    [0, '0m'],
    [59 * 60, '59m'],
    [3600, '1h'],
    [3600 + 25 * 60, '1h 25m'],
    [86400, '1d'],
    [2 * 86400 + 3 * 3600, '2d 3h'],
    [-7200, '2h'],
  ])('%i s → %s', (s, text) => expect(formatDuration(s)).toBe(text));
});

describe('isStraightLineType', () => {
  it('is true only for lines that Shift can snap', () => {
    expect(['trend', 'ray', 'extended'].every((t) => isStraightLineType(t as 'trend'))).toBe(true);
    expect(isStraightLineType('rect')).toBe(false);
    expect(isStraightLineType('fib')).toBe(false);
  });
});

describe('shownOn (timeframe visibility)', () => {
  it('shows a drawing on every timeframe unless it is limited', () => {
    expect(shownOn({}, '15m')).toBe(true);
    expect(shownOn({ timeframes: ['4h', '1d'] }, '4h')).toBe(true);
    expect(shownOn({ timeframes: ['4h', '1d'] }, '15m')).toBe(false);
    expect(shownOn({ timeframes: ['4h'] }, null)).toBe(true);
  });
});
