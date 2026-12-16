import { describe, expect, it } from 'vitest';
import type { Position } from '../src/drawings/model';
import { positionPath } from '../src/drawings/positionPath';
import type { Candle } from '../src/types';

const bar = (time: number, low: number, high: number, close = (low + high) / 2, open = close): Candle => ({ time, open, high, low, close });
const long: Position = { id: 'p', type: 'long', color: '#2962ff', entry: { time: 100, price: 100 }, tp: 110, sl: 95, endTime: 500 };
const short: Position = { ...long, type: 'short', tp: 90, sl: 105 };

describe('positionPath', () => {
  it('the trade opens on the bar that reaches the entry, then closes at the target', () => {
    const bars = [bar(100, 99, 101), bar(200, 98, 104), bar(300, 101, 111), bar(400, 50, 60)];
    expect(positionPath(long, bars)).toEqual({ start: 100, outcome: 'target', time: 300, price: 110 });
  });

  it('price never at the entry: no trade, nothing shown (the bug: a long under the price looked like a win)', () => {
    // The whole box above the entry, through the target: the entry was never reached.
    expect(positionPath(long, [bar(100, 105, 108), bar(200, 106, 115), bar(300, 112, 120)])).toBeNull();
  });

  it('opens later, when the price comes down to the entry', () => {
    const bars = [bar(100, 105, 108), bar(200, 102, 106), bar(300, 99, 103), bar(400, 94, 99)];
    expect(positionPath(long, bars)).toEqual({ start: 300, outcome: 'stop', time: 400, price: 95 });
  });

  it('a gap across the entry opens the trade too', () => {
    const bars = [bar(100, 103, 106, 104), bar(200, 96, 98, 97, 98)];
    expect(positionPath(long, bars)).toMatchObject({ start: 200, outcome: 'open', time: 200, price: 97 });
  });

  it('both levels in one bar after the entry: the stop', () => {
    expect(positionPath(long, [bar(100, 99, 101), bar(200, 90, 115)])).toEqual({ start: 100, outcome: 'stop', time: 200, price: 95 });
  });

  it('neither reached: the last close inside the box', () => {
    const bars = [bar(100, 99, 101), bar(200, 97, 104, 103), bar(300, 96, 105, 98), bar(600, 0, 1000)];
    // The bar at 600 is past the box's right edge (500) and doesn't count.
    expect(positionPath(long, bars)).toEqual({ start: 100, outcome: 'open', time: 300, price: 98 });
  });

  it('a short is the other way round', () => {
    expect(positionPath(short, [bar(100, 99, 101), bar(200, 95, 104), bar(300, 89, 99)])).toEqual({ start: 100, outcome: 'target', time: 300, price: 90 });
    expect(positionPath(short, [bar(100, 99, 101), bar(200, 99, 106)])).toEqual({ start: 100, outcome: 'stop', time: 200, price: 105 });
  });

  it('no bars in the box: no path', () => {
    expect(positionPath(long, [])).toBeNull();
  });
});
