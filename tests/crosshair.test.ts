import { describe, expect, it } from 'vitest';
import { predictPointer, TUNING_CROSSHAIR } from '../src/ui/crosshair';

describe('predictPointer', () => {
  it('draws the lines where a moving mouse is heading, a frame ahead', () => {
    // 1 px per ms to the right, 0.5 down: 16 ms ahead.
    const samples = [0, 8, 16, 24, 32].map((t) => ({ t, x: 100 + t, y: 50 + t / 2 }));
    const p = predictPointer(samples, 16);
    expect(p.x).toBeCloseTo(132 + 16, 6);
    expect(p.y).toBeCloseTo(66 + 8, 6);
  });

  it('stays on the mouse with one sample, and never goes further ahead than the cap', () => {
    expect(predictPointer([{ t: 0, x: 10, y: 20 }], 16)).toEqual({ x: 10, y: 20 });
    // 10 px per ms: 160 px ahead, capped.
    const fast = predictPointer([{ t: 0, x: 0, y: 0 }, { t: 10, x: 100, y: 0 }], 16);
    expect(fast.x).toBeCloseTo(100 + TUNING_CROSSHAIR.maxAhead, 6);
    // Old samples (the mouse paused) don't count.
    expect(predictPointer([{ t: 0, x: 0, y: 0 }, { t: 200, x: 50, y: 0 }], 16)).toEqual({ x: 50, y: 0 });
  });
});
