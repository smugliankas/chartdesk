import { describe, expect, it } from 'vitest';
import type { Position } from '../src/drawings/model';
import { positionPath } from '../src/drawings/positionPath';
import type { Candle } from '../src/types';

const bar = (time: number, low: number, high: number, close = (low + high) / 2): Candle => ({ time, open: close, high, low, close });
const long: Position = { id: 'p', type: 'long', color: '#2962ff', entry: { time: 100, price: 100 }, tp: 110, sl: 95, endTime: 500 };
const short: Position = { ...long, type: 'short', tp: 90, sl: 105 };

describe('positionPath', () => {
  it('a long that reaches its target ends there, on that bar', () => {
    const bars = [bar(100, 80, 120), bar(200, 98, 104), bar(300, 101, 111), bar(400, 50, 60)];
    // The entry's own bar (100) is left out, though its range covers both levels.
    expect(positionPath(long, bars)).toEqual({ outcome: 'target', time: 300, price: 110 });
  });

  it('a long that reaches its stop ends there', () => {
    expect(positionPath(long, [bar(200, 96, 104), bar(300, 94, 99)])).toEqual({ outcome: 'stop', time: 300, price: 95 });
  });

  it('both levels in one bar: the stop', () => {
    expect(positionPath(long, [bar(200, 90, 115)])).toEqual({ outcome: 'stop', time: 200, price: 95 });
  });

  it('neither reached: the last close inside the box', () => {
    const bars = [bar(200, 97, 104, 103), bar(300, 96, 105, 98), bar(600, 0, 1000)];
    // The bar at 600 is past the box's right edge (500) and doesn't count.
    expect(positionPath(long, bars)).toEqual({ outcome: 'open', time: 300, price: 98 });
  });

  it('a short is the other way round', () => {
    expect(positionPath(short, [bar(200, 95, 104), bar(300, 89, 99)])).toEqual({ outcome: 'target', time: 300, price: 90 });
    expect(positionPath(short, [bar(200, 99, 106)])).toEqual({ outcome: 'stop', time: 200, price: 105 });
  });

  it('nothing after the entry yet: no path', () => {
    expect(positionPath(long, [bar(100, 99, 101)])).toBeNull();
    expect(positionPath(long, [])).toBeNull();
  });
});
