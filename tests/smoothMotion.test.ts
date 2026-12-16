import { describe, expect, it } from 'vitest';
import { barSpacing, easeStep, scrollRange, wheelKind, zoomRange, dragGlide } from '../src/chart/smoothMotion';

/** Where the library puts bar `i` (lightweight-charts' indexToCoordinate). */
const xOf = (r: { from: number; to: number }, width: number, i: number) => width - 1 - (r.to - i + 0.5) * barSpacing(r, width);

describe('smooth motion', () => {
  it('tells a trackpad from a wheel that clicks', () => {
    expect(wheelKind({ deltaMode: 0, deltaX: 0, deltaY: 3.5 }, null)).toBe('trackpad');
    expect(wheelKind({ deltaMode: 0, deltaX: 2, deltaY: 1 }, null)).toBe('trackpad');
    // Windows: 100 a click, no fraction; Safari on a Mac mouse: a small delta but wheelDelta 120.
    expect(wheelKind({ deltaMode: 0, deltaX: 0, deltaY: 100 }, null)).toBe('notch');
    expect(wheelKind({ deltaMode: 0, deltaX: 0, deltaY: 4.000244140625, wheelDeltaY: -120 }, null)).toBe('notch');
    expect(wheelKind({ deltaMode: 1, deltaX: 0, deltaY: 3 }, null)).toBe('notch');
    // In the middle of a trackpad swipe a big delta is still the trackpad.
    expect(wheelKind({ deltaMode: 0, deltaX: 0, deltaY: 120, wheelDeltaY: -360 }, 'trackpad')).toBe('trackpad');
  });

  it('scrolls by pixels at the current bar spacing', () => {
    const r = { from: 0, to: 99 }; // 100 bars over 1000 px: 10 px a bar
    expect(barSpacing(r, 1000)).toBe(10);
    expect(scrollRange(r, 50, 1000)).toEqual({ from: 5, to: 104 });
    expect(scrollRange(r, -20, 1000)).toEqual({ from: -2, to: 97 });
  });

  it('zooms around the bar under the mouse, which stays where it is', () => {
    const r = { from: 100, to: 199 };
    const width = 1000;
    const x = 640;
    // The (fractional) bar at x before and after.
    const barAt = (range: { from: number; to: number }) => range.to + 0.5 - (width - 1 - x) / barSpacing(range, width);
    const closer = zoomRange(r, x, width, 1.25);
    expect(barSpacing(closer, width)).toBeCloseTo(12.5);
    expect(barAt(closer)).toBeCloseTo(barAt(r));
    expect(xOf(closer, width, 160)).toBeCloseTo(xOf(r, width, 160) + (xOf(r, width, 160) - x) * 0.25);
    const further = zoomRange(r, x, width, 0.5);
    expect(barSpacing(further, width)).toBeCloseTo(5);
    expect(barAt(further)).toBeCloseTo(barAt(r));
  });

  it('keeps bar spacing within its limits', () => {
    const r = { from: 0, to: 99 };
    expect(barSpacing(zoomRange(r, 500, 1000, 100), 1000)).toBeCloseTo(250); // a quarter of the width
    expect(barSpacing(zoomRange(r, 500, 1000, 0.001), 1000)).toBeCloseTo(0.5);
  });

  it('eases by time, not by frames', () => {
    expect(easeStep(16, 0)).toBe(1);
    // Two frames of 8 ms go as far as one of 16 ms.
    const one = easeStep(16, 50);
    const two = 1 - (1 - easeStep(8, 50)) ** 2;
    expect(two).toBeCloseTo(one);
    expect(easeStep(1000, 50)).toBeGreaterThan(0.99);
  });
});

describe('dragGlide', () => {
  const width = 1000;
  // 100 bars over 1000 px: 10 px a bar.
  const at = (t: number, from: number) => ({ t, from, to: from + 99 });

  it('glides on in the drag direction after a fast release, for a short, capped way', () => {
    // 2 px per ms: 160 px with dragTau 80, under the cap of 12% (120 px).
    const glide = dragGlide([at(0, 0), at(20, 4), at(40, 8)], at(50, 10), width);
    expect(glide).toBeCloseTo(12, 5);
    expect(dragGlide([at(0, 0)], at(50, -10), width)).toBeCloseTo(-12, 5);
    // 0.8 px per ms: 64 px.
    expect(dragGlide([at(0, 0)], at(50, 4), width)).toBeCloseTo(6.4, 5);
  });

  it('stops dead after a slow drag or when the mouse was held still before letting go', () => {
    expect(dragGlide([at(0, 0)], at(50, 1), width)).toBe(0);
    expect(dragGlide([at(0, 0), at(20, 10)], at(200, 10), width)).toBe(0);
    expect(dragGlide([], at(50, 10), width)).toBe(0);
  });

  it('does not glide after a drag that zoomed (the time scale)', () => {
    expect(dragGlide([at(0, 0)], { t: 50, from: 10, to: 150 }, width)).toBe(0);
  });
});
