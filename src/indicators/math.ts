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
