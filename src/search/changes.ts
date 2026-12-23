import type { Candle, Timeframe } from '../types';
import { TF_SECONDS } from '../types';

/** The time windows the search's top gainers and losers can be ranked over. */
export type MoverWindow = '1h' | '4h' | '24h' | '7d';
export const WINDOWS: readonly MoverWindow[] = ['1h', '4h', '24h', '7d'];
export const WINDOW_SECONDS: Record<MoverWindow, number> = { '1h': 3600, '4h': 14_400, '24h': 86_400, '7d': 604_800 };

/**
 * The bars a window is measured on: 5-minute bars for an hour or four (a reference price at
 * most five minutes off), hourly bars for a day or a week. A few more than the window needs, as
 * the last bar a source sends may be a few minutes old.
 */
export const WINDOW_BARS: Record<MoverWindow, { tf: Timeframe; count: number }> = {
  '1h': { tf: '5m', count: 52 },
  '4h': { tf: '5m', count: 52 },
  '24h': { tf: '1h', count: 26 },
  '7d': { tf: '1h', count: 170 },
};

/**
 * The price at moment `at` (seconds) from bars (oldest first, `step` seconds each): the open of
 * the bar it falls in, or, in a gap (a weekend), the close of the last bar before it. Null when
 * the bars start after it.
 */
export function priceAt(bars: readonly Candle[], at: number, step: number): number | null {
  let before: Candle | null = null;
  for (const b of bars) {
    if (b.time > at) break;
    if (at < b.time + step) return b.open;
    before = b;
  }
  return before ? before.close : null;
}

/**
 * Change in percent over `window` up to `now` (seconds): `price` (else the last close) against
 * the price `window` ago. Null without bars reaching back that far.
 */
export function changeOver(bars: readonly Candle[], tf: Timeframe, window: MoverWindow, now: number, price?: number): number | null {
  const last = bars.at(-1);
  if (!last) return null;
  const then = priceAt(bars, now - WINDOW_SECONDS[window], TF_SECONDS[tf]);
  const p = price ?? last.close;
  if (then === null || !(then > 0) || !(p > 0)) return null;
  return (p / then - 1) * 100;
}

/**
 * The top `limit` gainers (largest rise first, rises only) or losers (largest fall first, falls
 * only) among entries with a known change. Ties keep the entries' order (busiest first).
 */
export function rankMovers<T extends { change: number | null }>(entries: readonly T[], dir: 'gainers' | 'losers', limit: number): T[] {
  const sign = dir === 'gainers' ? 1 : -1;
  return entries
    .map((e, i) => ({ e, i }))
    .filter(({ e }) => e.change !== null && Number.isFinite(e.change) && e.change * sign > 0)
    .sort((a, b) => sign * (b.e.change! - a.e.change!) || a.i - b.i)
    .slice(0, limit)
    .map(({ e }) => e);
}

/** The closes of the bars from `since` (seconds) on: a sparkline's points. */
export function closesSince(bars: readonly Candle[], since: number): number[] {
  return bars.filter((b) => b.time >= since).map((b) => b.close);
}

/** SVG polyline points for values drawn into a w × h box (1 px kept free at the top and bottom). */
export function sparkPoints(values: readonly number[], w: number, h: number): string {
  if (values.length < 2) return '';
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  return values
    .map((v, i) => `${((i / (values.length - 1)) * w).toFixed(1)},${(h - 1 - ((v - lo) / span) * (h - 2)).toFixed(1)}`)
    .join(' ');
}
