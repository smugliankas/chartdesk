import type { Candle } from '../types';

/** One Heikin Ashi bar: what is drawn in place of a candle. The real bar stays the chart's own. */
export interface HeikinAshiBar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

/**
 * The Heikin Ashi bar for `c`, after `prev` (the HA bar before it; none for the first bar), as
 * TradingView works it out:
 *   close = (open + high + low + close) / 4 of the real bar,
 *   open  = (open + close) / 2 of the previous HA bar, or of the real bar for the first one,
 *   high  = the highest of the real high, the HA open and the HA close,
 *   low   = the lowest of the real low, the HA open and the HA close.
 * The first bars depend on where the loaded history starts; the difference fades within a few bars.
 */
export function nextHeikinAshi(prev: HeikinAshiBar | undefined, c: Candle): HeikinAshiBar {
  const close = (c.open + c.high + c.low + c.close) / 4;
  const open = prev ? (prev.open + prev.close) / 2 : (c.open + c.close) / 2;
  return { time: c.time, open, high: Math.max(c.high, open, close), low: Math.min(c.low, open, close), close };
}

/** Heikin Ashi bars for a run of real bars, oldest first. */
export function heikinAshi(candles: readonly Candle[]): HeikinAshiBar[] {
  const out: HeikinAshiBar[] = [];
  for (const c of candles) out.push(nextHeikinAshi(out[out.length - 1], c));
  return out;
}
