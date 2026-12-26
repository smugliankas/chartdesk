import { describe, expect, it } from 'vitest';
import type { Drawing } from '../src/drawings/model';
import { scaleSpan } from '../src/drawings/scaleSpan';

const base = { id: 'd', color: '#2962ff' };

describe('a selected drawing’s span on the scales', () => {
  it('takes a rectangle’s top, bottom, start and end whichever corner came first', () => {
    const d = { ...base, type: 'rect', p1: { time: 900, price: 120 }, p2: { time: 300, price: 100 } } as Drawing;
    expect(scaleSpan(d)).toEqual({ top: 120, bottom: 100, start: 300, end: 900 });
  });

  it('covers both lines of a parallel channel, the offset one below or above', () => {
    const d = { ...base, type: 'channel', p1: { time: 0, price: 100 }, p2: { time: 600, price: 130 }, offset: -25 } as Drawing;
    expect(scaleSpan(d)).toEqual({ top: 130, bottom: 75, start: 0, end: 600 });
  });

  it('works the same for Fibonacci, ranges, the fixed range profile and a trend line', () => {
    for (const type of ['fib', 'pricerange', 'daterange', 'dprange', 'vprofile', 'trend']) {
      const d = { ...base, type, p1: { time: 60, price: 5 }, p2: { time: 120, price: 7 } } as unknown as Drawing;
      expect(scaleSpan(d), type).toEqual({ top: 7, bottom: 5, start: 60, end: 120 });
    }
  });

  it('leaves out drawings whose price is a level on the scale already, and one-point marks', () => {
    expect(scaleSpan({ ...base, type: 'hline', price: 100 } as Drawing)).toBeNull();
    expect(scaleSpan({ ...base, type: 'hray', p: { time: 0, price: 100 } } as Drawing)).toBeNull();
    expect(scaleSpan({ ...base, type: 'note', p: { time: 0, price: 100 }, text: 'x' } as Drawing)).toBeNull();
    expect(scaleSpan({ ...base, type: 'long', entry: { time: 0, price: 100 } } as unknown as Drawing)).toBeNull(); // has its own labels
  });
});
