import type { Candle } from '../types';

/**
 * Volume profile: how much volume traded at each price over a run of bars, in rows of equal
 * height from the lowest low to the highest high, like TradingView's Visible Range Volume
 * Profile.
 *
 * TradingView reads each bar's volume from finer bars; here only the chart's bars are known,
 * so a bar's volume is spread evenly over its range, each row getting the share of the range
 * it covers. A bar that closes at or above its open counts as up volume, one below as down.
 */

export interface ProfileRow {
  low: number;
  high: number;
  up: number;
  down: number;
}

export interface VolumeProfile {
  rows: ProfileRow[];
  /** The row with the most volume: the point of control. */
  poc: number;
  /** The rows of the value area, from `vaLow` to `vaHigh` (indexes, both included). */
  vaLow: number;
  vaHigh: number;
  /** The most volume in one row (for scaling the bars). */
  max: number;
}

/**
 * The profile of the bars from `from` to `to` (the chart's visible logical range: bar indexes,
 * a bar reaching half a bar either side of its own) in `rowCount` rows, with the value area
 * holding `valueAreaPct` percent of the volume. A bar counts when any of it is in the range.
 * Null without bars or without volume.
 */
export function volumeProfile(candles: readonly Candle[], from: number, to: number, rowCount: number, valueAreaPct: number): VolumeProfile | null {
  const a = Math.max(0, Math.ceil(from - 0.5));
  const b = Math.min(candles.length - 1, Math.floor(to + 0.5));
  if (a > b || rowCount < 1) return null;
  let lo = Infinity;
  let hi = -Infinity;
  let total = 0;
  for (let i = a; i <= b; i++) {
    lo = Math.min(lo, candles[i].low);
    hi = Math.max(hi, candles[i].high);
    total += candles[i].volume ?? 0;
  }
  if (!(total > 0) || !Number.isFinite(lo)) return null;

  const n = Math.round(rowCount);
  const step = (hi - lo) / n || 1;
  const rows: ProfileRow[] = Array.from({ length: n }, (_, k) => ({ low: lo + k * step, high: lo + (k + 1) * step, up: 0, down: 0 }));
  const row = (price: number) => Math.min(n - 1, Math.max(0, Math.floor((price - lo) / step)));
  for (let i = a; i <= b; i++) {
    const c = candles[i];
    const v = c.volume ?? 0;
    if (!(v > 0)) continue;
    const side = c.close >= c.open ? 'up' : 'down';
    const r1 = row(c.low);
    const r2 = row(c.high);
    const range = c.high - c.low;
    if (r1 === r2 || range <= 0) {
      rows[r1][side] += v;
      continue;
    }
    for (let k = r1; k <= r2; k++) {
      const overlap = Math.min(c.high, rows[k].high) - Math.max(c.low, rows[k].low);
      if (overlap > 0) rows[k][side] += (v * overlap) / range;
    }
  }

  const sum = (k: number) => rows[k].up + rows[k].down;
  let poc = 0;
  for (let k = 1; k < n; k++) if (sum(k) > sum(poc)) poc = k;

  // The value area grows from the point of control a row at a time, toward the side with more
  // volume, until it holds the share asked for.
  const target = (total * Math.min(100, Math.max(0, valueAreaPct))) / 100;
  let vaLow = poc;
  let vaHigh = poc;
  let inArea = sum(poc);
  while (inArea < target && (vaLow > 0 || vaHigh < n - 1)) {
    const below = vaLow > 0 ? sum(vaLow - 1) : -1;
    const above = vaHigh < n - 1 ? sum(vaHigh + 1) : -1;
    if (above >= below) inArea += sum(++vaHigh);
    else inArea += sum(--vaLow);
  }
  return { rows, poc, vaLow, vaHigh, max: sum(poc) };
}
