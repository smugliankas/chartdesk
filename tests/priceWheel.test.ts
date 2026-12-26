import { describe, expect, it } from 'vitest';
import { priceWheelFactor, scalePriceRange } from '../src/chart/priceWheel';
import { TUNING } from '../src/chart/smoothMotion';

describe('scalePriceRange', () => {
  it('scales around the middle on a normal scale', () => {
    // 100…200, middle 150: half the span → 125…175.
    expect(scalePriceRange({ from: 100, to: 200 }, 0.5, false)).toEqual({ from: 125, to: 175 });
    expect(scalePriceRange({ from: 100, to: 200 }, 2, false)).toEqual({ from: 50, to: 250 });
  });

  it('scales around the middle in log prices on a log scale', () => {
    // 10…1000: log middle 100; twice the span in logs → 1…10000.
    const r = scalePriceRange({ from: 10, to: 1000 }, 2, true)!;
    expect(r.from).toBeCloseTo(1, 9);
    expect(r.to).toBeCloseTo(10_000, 6);
  });

  it('takes the ends in either order and falls back to a normal scale at or below zero', () => {
    expect(scalePriceRange({ from: 200, to: 100 }, 0.5, false)).toEqual({ from: 125, to: 175 });
    expect(scalePriceRange({ from: -10, to: 10 }, 2, true)).toEqual({ from: -20, to: 20 });
  });

  it('refuses a factor or a range that means nothing', () => {
    expect(scalePriceRange({ from: 100, to: 200 }, 0, false)).toBeNull();
    expect(scalePriceRange({ from: 100, to: 200 }, Number.NaN, false)).toBeNull();
    expect(scalePriceRange({ from: 100, to: 100 }, 0.5, false)).toBeNull();
    expect(scalePriceRange({ from: 100, to: 200 }, 1e9, false)).toBeNull();
  });
});

describe('priceWheelFactor', () => {
  it('spreads the prices on a wheel up and packs them in on a wheel down', () => {
    expect(priceWheelFactor(-100, 'notch', false)).toBeCloseTo(Math.exp(-TUNING.zoomPerNotch), 12);
    expect(priceWheelFactor(100, 'notch', false)).toBeCloseTo(Math.exp(TUNING.zoomPerNotch), 12);
    // Up and down cancel out.
    expect(priceWheelFactor(-100, 'notch', false) * priceWheelFactor(100, 'notch', false)).toBeCloseTo(1, 12);
  });

  it('follows a trackpad by the pixel and a pinch faster', () => {
    expect(priceWheelFactor(10, 'trackpad', false)).toBeCloseTo(Math.exp(10 * TUNING.zoomPerPx), 12);
    expect(priceWheelFactor(10, 'trackpad', true)).toBeCloseTo(Math.exp(10 * TUNING.pinchPerPx), 12);
  });
});
