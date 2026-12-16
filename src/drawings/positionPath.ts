import type { Candle } from '../types';
import type { Position } from './model';
import { barsBetween } from './rangeProfile';

/**
 * Where a long/short position's price went, as TradingView shows it: from the bar after the
 * entry, bar by bar up to the position's right edge, until the target or the stop is reached.
 * `outcome` 'target' or 'stop': the trade ended at that level on the bar at `time`. 'open':
 * neither was reached; `time` and `price` are the last bar's close inside the box.
 */
export type PositionPath = { outcome: 'target' | 'stop' | 'open'; time: number; price: number };

export function positionPath(d: Position, candles: readonly Candle[]): PositionPath | null {
  const range = barsBetween(candles, d.entry.time, d.endTime);
  if (!range) return null;
  const long = d.type === 'long';
  let last: Candle | null = null;
  for (let i = range.from; i <= range.to; i++) {
    const bar = candles[i];
    // The entry's own bar is where the trade was placed, not part of it.
    if (bar.time <= d.entry.time) continue;
    const stop = long ? bar.low <= d.sl : bar.high >= d.sl;
    const target = long ? bar.high >= d.tp : bar.low <= d.tp;
    // Both in one bar: which came first can't be told from the bar, so the stop (the cautious
    // reading).
    if (stop) return { outcome: 'stop', time: bar.time, price: d.sl };
    if (target) return { outcome: 'target', time: bar.time, price: d.tp };
    last = bar;
  }
  return last ? { outcome: 'open', time: last.time, price: last.close } : null;
}
