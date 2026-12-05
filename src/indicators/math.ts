/**
 * Indicator math, worked out the way TradingView's Pine Script does it (ta.sma, ta.ema, ta.rma,
 * ta.rsi, ta.stdev, ta.vwap), so the values match side by side. Every function takes the whole
 * series and returns one value per bar; null where there is not enough data yet.
 */

import type { Candle } from '../types';

export type Source = 'close' | 'open' | 'high' | 'low' | 'hl2' | 'hlc3' | 'ohlc4';

export const SOURCES: readonly Source[] = ['close', 'open', 'high', 'low', 'hl2', 'hlc3', 'ohlc4'];

export function sourceOf(candles: readonly Candle[], source: Source): number[] {
  switch (source) {
    case 'open':
      return candles.map((c) => c.open);
    case 'high':
      return candles.map((c) => c.high);
    case 'low':
      return candles.map((c) => c.low);
    case 'hl2':
      return candles.map((c) => (c.high + c.low) / 2);
    case 'hlc3':
      return candles.map((c) => (c.high + c.low + c.close) / 3);
    case 'ohlc4':
      return candles.map((c) => (c.open + c.high + c.low + c.close) / 4);
    default:
      return candles.map((c) => c.close);
  }
}

/** Simple moving average: the mean of the last `n` values. */
export function sma(values: readonly number[], n: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= n) sum -= values[i - n];
    if (i >= n - 1) out[i] = sum / n;
  }
  return out;
}

/** Exponential moving average (Pine's ta.ema): weight 2 / (n + 1), started from the mean of the first n. */
export function ema(values: readonly number[], n: number): (number | null)[] {
  return smoothed(values, n, 2 / (n + 1));
}

/** Wilder's moving average (Pine's ta.rma): weight 1 / n, started from the mean of the first n. */
export function rma(values: readonly number[], n: number): (number | null)[] {
  return smoothed(values, n, 1 / n);
}

/** An average that weighs each new value by `alpha`, started from the mean of the first n. */
function smoothed(values: readonly number[], n: number, alpha: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  let prev: number | null = null;
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    if (prev === null) {
      sum += values[i];
      if (i === n - 1) prev = sum / n;
    } else prev = alpha * values[i] + (1 - alpha) * prev;
    out[i] = prev;
  }
  return out;
}

/** Relative strength index (Pine's ta.rsi), 0 to 100. */
export function rsi(values: readonly number[], n: number): (number | null)[] {
  if (values.length < 2) return values.map(() => null);
  const up: number[] = [];
  const down: number[] = [];
  for (let i = 1; i < values.length; i++) {
    const change = values[i] - values[i - 1];
    up.push(Math.max(change, 0));
    down.push(Math.max(-change, 0));
  }
  const avgUp = rma(up, n);
  const avgDown = rma(down, n);
  return [
    null,
    ...avgUp.map((u, i) => {
      const d = avgDown[i];
      if (u === null || d === null) return null;
      if (d === 0) return 100;
      if (u === 0) return 0;
      return 100 - 100 / (1 + u / d);
    }),
  ];
}

/** Standard deviation of the last `n` values, as Pine's ta.stdev (divides by n). */
export function stdev(values: readonly number[], n: number): (number | null)[] {
  const mean = sma(values, n);
  return values.map((_, i) => {
    const m = mean[i];
    if (m === null) return null;
    let sum = 0;
    for (let k = i - n + 1; k <= i; k++) sum += (values[k] - m) ** 2;
    return Math.sqrt(sum / n);
  });
}

/** Bollinger Bands: the moving average, and `mult` standard deviations above and below it. */
export function bollinger(values: readonly number[], n: number, mult: number): { basis: (number | null)[]; upper: (number | null)[]; lower: (number | null)[] } {
  const basis = sma(values, n);
  const dev = stdev(values, n);
  return {
    basis,
    upper: basis.map((b, i) => (b === null || dev[i] === null ? null : b + mult * dev[i]!)),
    lower: basis.map((b, i) => (b === null || dev[i] === null ? null : b - mult * dev[i]!)),
  };
}

/**
 * Volume-weighted average price, starting over each day (UTC, the way crypto exchanges count
 * days). Bars without volume leave it where it was; null until a bar of the day has volume.
 */
export function vwap(candles: readonly Candle[], source: Source = 'hlc3'): (number | null)[] {
  const price = sourceOf(candles, source);
  const out: (number | null)[] = [];
  let day = -1;
  let pv = 0;
  let vol = 0;
  for (let i = 0; i < candles.length; i++) {
    const d = Math.floor(candles[i].time / 86_400);
    if (d !== day) {
      day = d;
      pv = 0;
      vol = 0;
    }
    const v = candles[i].volume ?? 0;
    pv += price[i] * v;
    vol += v;
    out.push(vol > 0 ? pv / vol : null);
  }
  return out;
}

/** True range (Pine's ta.tr): the bar's high to low, stretched to the previous close if it gapped. */
export function trueRange(candles: readonly Candle[]): number[] {
  return candles.map((c, i) => (i === 0 ? c.high - c.low : Math.max(c.high - c.low, Math.abs(c.high - candles[i - 1].close), Math.abs(c.low - candles[i - 1].close))));
}

/** Average true range (Pine's ta.atr): Wilder's average of the true range. */
export function atr(candles: readonly Candle[], n: number): (number | null)[] {
  return rma(trueRange(candles), n);
}

/** SMA of a series with gaps (nulls): null wherever the last n values include one, as in Pine. */
function smaOfGaps(values: readonly (number | null)[], n: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  let sum = 0;
  let gaps = 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v === null) gaps++;
    else sum += v;
    if (i >= n) {
      const old = values[i - n];
      if (old === null) gaps--;
      else sum -= old;
    }
    if (i >= n - 1 && gaps === 0) out[i] = sum / n;
  }
  return out;
}

/**
 * Stochastic (TradingView's "Stoch"): %K is where the close sits in the range of the last
 * `kLength` bars (0 at the lowest low, 100 at the highest high), averaged over `kSmooth` bars;
 * %D is %K averaged over `dSmooth` bars.
 */
export function stochastic(candles: readonly Candle[], kLength: number, kSmooth: number, dSmooth: number): { k: (number | null)[]; d: (number | null)[] } {
  const raw: (number | null)[] = candles.map((c, i) => {
    if (i < kLength - 1) return null;
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = i - kLength + 1; j <= i; j++) {
      hi = Math.max(hi, candles[j].high);
      lo = Math.min(lo, candles[j].low);
    }
    // A range of zero (a flat market) has no place in it: no value, as in Pine.
    return hi === lo ? null : (100 * (c.close - lo)) / (hi - lo);
  });
  const k = smaOfGaps(raw, kSmooth);
  const d = smaOfGaps(k, dSmooth);
  return { k, d };
}

/**
 * MACD (Pine's ta.macd): the fast EMA less the slow one, its signal line (an EMA of it), and
 * the histogram between them.
 */
export function macd(values: readonly number[], fast: number, slow: number, signal: number): { macd: (number | null)[]; signal: (number | null)[]; histogram: (number | null)[] } {
  const f = ema(values, fast);
  const s = ema(values, slow);
  const line = f.map((x, i) => (x === null || s[i] === null ? null : x - s[i]!));
  // The signal starts once the MACD line has `signal` values (it is null until the slow EMA starts).
  const first = line.findIndex((x) => x !== null);
  const sig = first < 0 ? line.map(() => null) : [...new Array<null>(first).fill(null), ...ema(line.slice(first) as number[], signal)];
  return { macd: line, signal: sig, histogram: line.map((x, i) => (x === null || sig[i] === null ? null : x - sig[i]!)) };
}

/**
 * Supertrend (Pine's ta.supertrend): bands `factor` ATRs above and below the bar's middle
 * (hl2), each only allowed to tighten while price stays on its side. The line follows the lower
 * band in an uptrend and the upper one in a downtrend, and switches when a close crosses it.
 * `up` has the line's values in uptrends, `down` in downtrends (null elsewhere), so each can be
 * drawn in its own color with a break where the trend turns.
 */
export function supertrend(candles: readonly Candle[], n: number, factor: number): { up: (number | null)[]; down: (number | null)[] } {
  const range = atr(candles, n);
  const up: (number | null)[] = new Array(candles.length).fill(null);
  const down: (number | null)[] = new Array(candles.length).fill(null);
  // Pine's nz(): a band before the first ATR counts as 0.
  let prevLower = 0;
  let prevUpper = 0;
  let prevLine: number | null = null;
  for (let i = 0; i < candles.length; i++) {
    const a = range[i];
    if (a === null) continue;
    const c = candles[i];
    const mid = (c.high + c.low) / 2;
    const prevClose = i > 0 ? candles[i - 1].close : c.close;
    let lower = mid - factor * a;
    let upper = mid + factor * a;
    lower = lower > prevLower || prevClose < prevLower ? lower : prevLower;
    upper = upper < prevUpper || prevClose > prevUpper ? upper : prevUpper;
    let direction: 1 | -1;
    if (i === 0 || range[i - 1] === null) direction = 1;
    else if (prevLine === prevUpper) direction = c.close > upper ? -1 : 1;
    else direction = c.close < lower ? 1 : -1;
    const line = direction === -1 ? lower : upper;
    if (direction === -1) up[i] = line;
    else down[i] = line;
    prevLower = lower;
    prevUpper = upper;
    prevLine = line;
  }
  return { up, down };
}
