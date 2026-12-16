import { describe, expect, it } from 'vitest';
import { barSpacing, easeStep, scrollRange, wheelKind, zoomRange, dragGlide, springStep, sparseWheel } from '../src/chart/smoothMotion';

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
    // Shift + wheel on Windows: the click comes sideways.
    expect(wheelKind({ deltaMode: 0, deltaX: 100, deltaY: 0 }, null)).toBe('notch');
    expect(wheelKind({ deltaMode: 0, deltaX: 4.5, deltaY: 0, wheelDeltaX: -120 }, null)).toBe('notch');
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
    // 2 px per ms: 70 px with dragTau 35, over the cap of 4% (40 px).
    const glide = dragGlide([at(0, 0), at(20, 4), at(40, 8)], at(50, 10), width);
    expect(glide).toBeCloseTo(4, 5);
    expect(dragGlide([at(0, 0)], at(50, -10), width)).toBeCloseTo(-4, 5);
    // 0.8 px per ms: 28 px.
    expect(dragGlide([at(0, 0)], at(50, 4), width)).toBeCloseTo(2.8, 5);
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

describe('springStep', () => {
  it('settles on the target from rest without overshooting', () => {
    let x = 0;
    let v = 0;
    let max = 0;
    for (let t = 0; t < 1000; t += 16) {
      [x, v] = springStep(x, v, 90, 16, 70);
      max = Math.max(max, x);
    }
    expect(x).toBeCloseTo(90, 2);
    expect(max).toBeLessThanOrEqual(90 + 1e-9);
  });

  it('keeps its speed when the target moves on (the next click of a wheel)', () => {
    let x = 0;
    let v = 0;
    for (let t = 0; t < 80; t += 16) [x, v] = springStep(x, v, 90, 16, 70);
    const [, after] = springStep(x, v, 180, 0, 70);
    expect(after).toBeCloseTo(v, 9);
  });

  it('turns an evenly turned wheel into a far more even motion than plain easing', () => {
    // 90 px a click every 120 ms, frames of 16 ms: the slowest frame against the fastest, after the start.
    const evenness = (stepFn: (x: number, v: number, target: number) => [number, number]) => {
      let x = 0;
      let v = 0;
      let target = 0;
      const speeds: number[] = [];
      for (let t = 0; t < 1500; t += 16) {
        if (t % 120 < 16) target += 90;
        const before = x;
        [x, v] = stepFn(x, v, target);
        if (t > 400) speeds.push(x - before);
      }
      return Math.min(...speeds) / Math.max(...speeds);
    };
    const spring = evenness((x, v, target) => springStep(x, v, target, 16, 70));
    const eased = evenness((x, _v, target) => [x + (target - x) * easeStep(16, 110), 0]);
    expect(spring).toBeGreaterThan(0.6);
    expect(eased).toBeLessThan(0.45);
  });
});

describe('sparseWheel', () => {
  it('moves a gesture by the spring off the Mac once its events come sparsely, until it ends', () => {
    expect(sparseWheel(false, 500, true, false)).toBe(false); // the first event of a gesture
    expect(sparseWheel(false, 16, false, false)).toBe(false); // a trackpad: one event a frame
    expect(sparseWheel(false, 40, false, false)).toBe(true); // a mouse with fine steps
    expect(sparseWheel(true, 8, false, false)).toBe(true); // stays so for the gesture
    expect(sparseWheel(true, 300, true, false)).toBe(false); // a new gesture starts over
    expect(sparseWheel(false, 40, false, true)).toBe(false); // never on the Mac
  });
});
