import type { Candle } from '../types';
import type { Position } from './model';
import { barsBetween } from './rangeProfile';

/**
 * Where a long/short position's trade went, as TradingView shows it. The trade opens on the
 * first bar (from the position's left edge on) whose price reaches the entry, at `start`; until
 * then there is no trade and nothing to show. From the next bar on, up to the position's right
 * edge, it closes on the first bar that reaches the target or the stop. `outcome` 'target' or
 * 'stop': closed at that level on the bar at `time`. 'open': neither was reached; `time` and
 * `price` are the last bar's close inside the box (the trade's opening bar itself when it is the
 * last one).
 */
export type PositionPath = { start: number; outcome: 'target' | 'stop' | 'open'; time: number; price: number };

export function positionPath(d: Position, candles: readonly Candle[]): PositionPath | null {
  const range = barsBetween(candles, d.entry.time, d.endTime);
  if (!range) return null;
  const long = d.type === 'long';
  const entry = d.entry.price;

  // The bar where the price reaches the entry: its range covers it, or it opened past it after
  // the previous bar closed on the other side (a gap).
  let open = -1;
  for (let i = range.from; i <= range.to; i++) {
    const bar = candles[i];
    const prev = i > range.from ? candles[i - 1] : null;
    const touched = bar.low <= entry && bar.high >= entry;
    const gapped = prev !== null && Math.sign(prev.close - entry) !== Math.sign(bar.open - entry);
    if (touched || gapped) {
      open = i;
      break;
    }
  }
  if (open < 0) return null;
  const start = candles[open].time;

  let last = candles[open];
  for (let i = open + 1; i <= range.to; i++) {
    const bar = candles[i];
    const stop = long ? bar.low <= d.sl : bar.high >= d.sl;
    const target = long ? bar.high >= d.tp : bar.low <= d.tp;
    // Both in one bar: which came first can't be told from the bar, so the stop (the cautious
    // reading).
    if (stop) return { start, outcome: 'stop', time: bar.time, price: d.sl };
    if (target) return { start, outcome: 'target', time: bar.time, price: d.tp };
    last = bar;
  }
  return { start, outcome: 'open', time: last.time, price: last.close };
}
