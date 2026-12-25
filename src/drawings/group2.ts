import type { Candle } from '../types';
import { firstBarFrom } from './anchoredVwap';
import type { PatternDrawing, PitchforkVariant } from './model';

/**
 * The math of the second group of drawing tools (pitchfork, regression trend, Fibonacci time,
 * rotated rectangle, wave and harmonic patterns), kept apart from the drawing so it can be tested.
 * Screen points are pane pixels; on screen a bar's x is linear in its index, so halfway on
 * screen is halfway in bars.
 */
export interface XY {
  x: number;
  y: number;
}

const mid = (a: XY, b: XY): XY => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** Where a pitchfork's median line starts, for its points A, B (C is not needed). */
export function pitchforkOrigin(variant: PitchforkVariant, a: XY, b: XY): XY {
  if (variant === 'schiff') return { x: a.x, y: (a.y + b.y) / 2 };
  if (variant === 'modified') return mid(a, b);
  return a;
}

export interface ForkLine {
  /** 0 for the median line, else the level (1: through B and C). */
  level: number;
  /** Which side of the median: 1 toward B, −1 toward C, 0 the median itself. */
  side: number;
  from: XY;
  /** The way it runs (the median's), not of length 1. */
  dir: XY;
}

/**
 * A pitchfork's lines: the median from its start through the middle M of B–C, and for each
 * level k a line parallel to it through M + k·(B − M) and through M + k·(C − M). Null when the
 * median has no length (the start is on M).
 */
export function pitchforkLines(variant: PitchforkVariant, a: XY, b: XY, c: XY, levels: readonly number[]): ForkLine[] | null {
  const o = pitchforkOrigin(variant, a, b);
  const m = mid(b, c);
  const dir = { x: m.x - o.x, y: m.y - o.y };
  if (Math.hypot(dir.x, dir.y) < 1e-9) return null;
  const out: ForkLine[] = [{ level: 0, side: 0, from: o, dir }];
  for (const k of levels) {
    if (!(k > 0)) continue;
    out.push({ level: k, side: 1, from: { x: m.x + k * (b.x - m.x), y: m.y + k * (b.y - m.y) }, dir });
    out.push({ level: k, side: -1, from: { x: m.x + k * (c.x - m.x), y: m.y + k * (c.y - m.y) }, dir });
  }
  return out;
}

/** A regression trend worked out from the bars: the line's value at its first and last bar, and the closes' spread around it. */
export interface Regression {
  /** First and last bar index. */
  from: number;
  to: number;
  /** The line's value at `from` and at `to`. */
  start: number;
  end: number;
  /** Standard deviation of the closes around the line. */
  dev: number;
}

/**
 * Least squares line through the closes of the bars from the one at time `t1` to the one at
 * `t2` (either way round), by bar index. Null with fewer than two bars.
 */
export function regressionTrend(candles: readonly Candle[], t1: number, t2: number): Regression | null {
  const a = Math.min(t1, t2);
  const b = Math.max(t1, t2);
  const from = firstBarFrom(candles, a);
  if (from < 0) return null;
  let to = from;
  while (to + 1 < candles.length && candles[to + 1].time <= b) to++;
  const n = to - from + 1;
  if (n < 2) return null;
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (let i = 0; i < n; i++) {
    const y = candles[from + i].close;
    sx += i;
    sy += y;
    sxx += i * i;
    sxy += i * y;
  }
  const slope = (n * sxy - sx * sy) / (n * sxx - sx * sx);
  const intercept = (sy - slope * sx) / n;
  let ss = 0;
  for (let i = 0; i < n; i++) {
    const r = candles[from + i].close - (intercept + slope * i);
    ss += r * r;
  }
  return { from, to, start: intercept, end: intercept + slope * (n - 1), dev: Math.sqrt(ss / n) };
}

/**
 * The four corners of a rotated rectangle: a and b, then the far side as far from the line
 * a→b as c is (on c's side). Null when a and b are the same point.
 */
export function rotatedCorners(a: XY, b: XY, c: XY): [XY, XY, XY, XY] | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-9) return null;
  const nx = -dy / len;
  const ny = dx / len;
  const w = (c.x - a.x) * nx + (c.y - a.y) * ny;
  return [a, b, { x: b.x + nx * w, y: b.y + ny * w }, { x: a.x + nx * w, y: a.y + ny * w }];
}

/** The labels of a pattern's points ('' for an unlabelled start). */
export function patternLabels(type: PatternDrawing['type']): readonly string[] {
  switch (type) {
    case 'elliottimpulse': return ['', '1', '2', '3', '4', '5'];
    case 'elliottcorrection': return ['', 'A', 'B', 'C'];
    case 'xabcd': return ['X', 'A', 'B', 'C', 'D'];
    case 'abcd': return ['A', 'B', 'C', 'D'];
  }
}

/**
 * Whether point i's label goes above it: when it is a top (higher than the points beside it, or
 * than its one neighbour at an end), else below. Prices, so it holds on any scale.
 */
export function labelAbove(prices: readonly number[], i: number): boolean {
  const p = prices[i];
  const prev = prices[i - 1];
  const next = prices[i + 1];
  if (prev === undefined && next === undefined) return true;
  if (prev === undefined) return p >= next;
  if (next === undefined) return p >= prev;
  return p >= (prev + next) / 2;
}

/** A ratio written on the dashed line between two of a pattern's points. */
export interface PatternRatio {
  from: number;
  to: number;
  ratio: number;
}

/**
 * The ratios of a harmonic pattern's legs, as TradingView writes them: on X–B the retracement
 * AB / XA, on A–C BC / AB, on B–D CD / BC, on X–D AD / XA (ABCD has the middle two). By price.
 * A leg of no height gives no ratio.
 */
export function patternRatios(type: PatternDrawing['type'], prices: readonly number[]): PatternRatio[] {
  const leg = (i: number, j: number) => Math.abs(prices[j] - prices[i]);
  const ratio = (num: number, den: number) => (den > 0 ? num / den : NaN);
  const out: PatternRatio[] = [];
  const add = (from: number, to: number, r: number) => {
    if (to < prices.length && Number.isFinite(r)) out.push({ from, to, ratio: r });
  };
  if (type === 'xabcd') {
    add(0, 2, ratio(leg(1, 2), leg(0, 1)));
    add(1, 3, ratio(leg(2, 3), leg(1, 2)));
    add(2, 4, ratio(leg(3, 4), leg(2, 3)));
    add(0, 4, ratio(leg(1, 4), leg(0, 1)));
  } else if (type === 'abcd') {
    add(0, 2, ratio(leg(1, 2), leg(0, 1)));
    add(1, 3, ratio(leg(2, 3), leg(1, 2)));
  }
  return out;
}

/**
 * The bar indexes of a Fibonacci time drawing's lines: `start` plus each level times `span`
 * bars (time zones: from p1 by p1→p2; trend-based: from p3 by p1→p2).
 */
export function fibTimeIndexes(start: number, span: number, levels: readonly number[]): { level: number; index: number }[] {
  return levels.map((level) => ({ level, index: start + level * span }));
}
