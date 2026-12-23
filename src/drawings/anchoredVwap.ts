import type { Candle } from '../types';

/** An anchored VWAP worked out over the bars from its anchor: one value per bar. */
export interface VwapLine {
  /** Index of the anchor bar (the first value's). */
  from: number;
  /** For each bar from `from` on: the VWAP so far, and the standard deviation of price around it (volume weighted). NaN before any volume. */
  vwap: Float64Array;
  dev: Float64Array;
}

/** The first bar at or after `time`, or -1 when there is none. */
export function firstBarFrom(candles: readonly Candle[], time: number): number {
  let a = 0;
  let b = candles.length;
  while (a < b) {
    const mid = (a + b) >> 1;
    if (candles[mid].time < time) a = mid + 1;
    else b = mid;
  }
  return a < candles.length ? a : -1;
}

/**
 * The VWAP from the bar at or after `time` to the last bar, as TradingView's: each bar's price is
 * its hlc3, weighted by its volume, summed from the anchor; the bands' standard deviation is
 * √(Σ v·p² / Σ v − vwap²). Null when there is no such bar or none of them has volume.
 */
export function anchoredVwap(candles: readonly Candle[], time: number): VwapLine | null {
  const from = firstBarFrom(candles, time);
  if (from < 0) return null;
  const n = candles.length - from;
  const vwap = new Float64Array(n);
  const dev = new Float64Array(n);
  let sumV = 0;
  let sumPV = 0;
  let sumP2V = 0;
  let any = false;
  for (let i = 0; i < n; i++) {
    const c = candles[from + i];
    const v = c.volume ?? 0;
    if (v > 0 && Number.isFinite(v)) {
      const p = (c.high + c.low + c.close) / 3;
      sumV += v;
      sumPV += p * v;
      sumP2V += p * p * v;
      any = true;
    }
    if (sumV > 0) {
      const mean = sumPV / sumV;
      vwap[i] = mean;
      dev[i] = Math.sqrt(Math.max(0, sumP2V / sumV - mean * mean));
    } else {
      vwap[i] = NaN;
      dev[i] = NaN;
    }
  }
  return any ? { from, vwap, dev } : null;
}
