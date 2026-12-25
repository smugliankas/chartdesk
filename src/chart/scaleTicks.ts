/*
 * Which prices and bars get a label on the scales: lightweight-charts' own choice (5.3.0's
 * PriceTickMarkBuilder and TickMarks), worked out here too so scaleLabels.ts can draw those
 * labels itself and fade them in and out, right where the library draws its grid lines.
 * Keep it in step with the library when it is updated (tests/scaleTicks.test.ts).
 */

const EPS = 1e-14;
const greaterOrEqual = (a: number, b: number, eps: number) => b - a <= eps;
const equal = (a: number, b: number, eps: number) => Math.abs(a - b) < eps;

/** The library's tick span for one way of dividing (`dividers`), as its PriceTickSpanCalculator. */
function spanWith(base: number, dividers: readonly number[], high: number, low: number, maxTickSpan: number): number {
  const minMove = base === 0 ? 0 : 1 / base;
  let span = Math.pow(10, Math.max(0, Math.ceil(Math.log10(high - low))));
  let index = 0;
  let c = dividers[0];
  for (;;) {
    const goOn =
      greaterOrEqual(span, minMove, EPS) && span > minMove + EPS && greaterOrEqual(span, maxTickSpan * c, EPS) && greaterOrEqual(span, 1, EPS);
    if (!goOn) break;
    span /= c;
    c = dividers[++index % dividers.length];
  }
  if (span <= minMove + EPS) span = minMove;
  span = Math.max(1, span);
  // A decimal base (prices with 10^n steps): below 1 by 2, 2.5, 2…
  const fractional = [2, 2.5, 2];
  if (equal(span, 1, EPS)) {
    index = 0;
    c = fractional[0];
    while (greaterOrEqual(span, maxTickSpan * c, EPS) && span > minMove + EPS) {
      span /= c;
      c = fractional[++index % fractional.length];
    }
  }
  return span;
}

/** How far apart two price labels are. */
export function priceTickSpan(high: number, low: number, scaleHeight: number, fontSize: number, base: number): number {
  const markHeight = Math.ceil(fontSize * TICK_MARK_DENSITY);
  const maxTickSpan = ((high - low) * markHeight) / scaleHeight;
  return Math.min(
    spanWith(base, [2, 2.5, 2], high, low, maxTickSpan),
    spanWith(base, [2, 2, 2.5], high, low, maxTickSpan),
    spanWith(base, [2.5, 2, 2], high, low, maxTickSpan),
  );
}

/** The library's default tickMarkDensity. */
const TICK_MARK_DENSITY = 2.5;

export interface PriceScaleView {
  /** The scale's height in pixels. */
  height: number;
  fontSize: number;
  /** 1 / the price's smallest step (100 for two decimals). */
  base: number;
  /** The price at a y, and back. */
  valueAt: (y: number) => number | null;
  yOf: (value: number) => number | null;
  /** A log scale: the step is worked out again after each label. */
  log: boolean;
}

/** The prices that get a label, top to bottom, with their y. */
export function priceMarks(v: PriceScaleView): { value: number; y: number }[] {
  const bottom = v.valueAt(v.height - 1);
  const top = v.valueAt(0);
  if (bottom === null || top === null) return [];
  const high = Math.max(bottom, top);
  const low = Math.min(bottom, top);
  if (high === low || !Number.isFinite(high) || !Number.isFinite(low)) return [];
  let span = priceTickSpan(high, low, v.height, v.fontSize, v.base);
  const markHeight = Math.ceil(v.fontSize * TICK_MARK_DENSITY);
  let mod = high % span;
  mod += mod < 0 ? span : 0;
  const marks: { value: number; y: number }[] = [];
  let prev: number | null = null;
  for (let value = high - mod; value > low; value -= span) {
    const y = v.yOf(value);
    if (y === null) continue;
    // Room for it (a log scale's labels crowd at one end).
    if (prev !== null && Math.abs(y - prev) < markHeight) continue;
    if (y < 0 || y > v.height - 1) continue;
    marks.push({ value, y });
    prev = y;
    if (v.log) span = priceTickSpan(value, low, v.height, v.fontSize, v.base);
    if (marks.length > 1000) break;
  }
  return marks;
}

/** How wide the library reckons a time label is (its tickMarkMaxCharacterLength, 8). */
export function timeLabelWidth(fontSize: number): number {
  return (fontSize + 4) * 5;
}

/**
 * The bars that get a time label, as the library picks them: the strongest marks first (years,
 * months, days, hours…), each kept if no kept mark is closer than a label's width in bars.
 * `weights[i]` is bar i's weight (localTicks.ts localTickWeight).
 */
export function timeMarks(weights: readonly number[], barSpacing: number, maxLabelWidth: number): number[] {
  const perMark = Math.ceil(maxLabelWidth / barSpacing);
  const byWeight = new Map<number, number[]>();
  weights.forEach((w, i) => {
    const list = byWeight.get(w);
    if (list) list.push(i);
    else byWeight.set(w, [i]);
  });
  let marks: number[] = [];
  for (const weight of [...byWeight.keys()].sort((a, b) => b - a)) {
    const prev = marks;
    marks = [];
    let p = 0;
    let right = Infinity;
    let left = -Infinity;
    for (const index of byWeight.get(weight)!) {
      while (p < prev.length) {
        const last = prev[p];
        if (last < index) {
          p++;
          marks.push(last);
          left = last;
          right = Infinity;
        } else {
          right = last;
          break;
        }
      }
      if (right - index >= perMark && index - left >= perMark) {
        marks.push(index);
        left = index;
      }
    }
    for (; p < prev.length; p++) marks.push(prev[p]);
  }
  return marks;
}

/**
 * The weight at and above which time labels are bold (the library's maxTickMarkWeight): the
 * strongest shown, but hours count as one (15:00 bold and 14:00 not looked odd).
 */
export function boldWeight(shown: readonly number[]): number {
  let max = Math.max(...shown);
  if (max > 30 && max < 50) max = 30;
  return max;
}

/** The library's tick mark type for a weight (with times shown, seconds not). */
export function tickTypeOf(weight: number): 0 | 1 | 2 | 3 {
  if (weight >= 70) return 0; // year
  if (weight >= 60) return 1; // month
  if (weight >= 50) return 2; // day of month
  return 3; // time
}
