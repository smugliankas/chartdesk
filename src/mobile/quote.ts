import { locale } from '../i18n';
import type { Candle } from '../types';

/**
 * The change the header shows next to the last price: since the close of the bar that ended
 * 24 hours before the last one (on a daily or longer chart, the bar before it). Null without
 * enough bars. A percentage.
 */
export function dayChange(candles: readonly Candle[], intervalSeconds: number): number | null {
  const n = candles.length;
  if (n < 2) return null;
  const last = candles[n - 1];
  let base: Candle | undefined;
  if (intervalSeconds >= 86_400) base = candles[n - 2];
  else {
    const since = last.time - 86_400;
    // The last bar that started at or before then (bars are oldest first).
    let lo = 0;
    let hi = n - 1;
    if (candles[0].time > since) return null;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (candles[mid].time <= since) lo = mid;
      else hi = mid - 1;
    }
    base = candles[lo];
  }
  if (!base || !base.close) return null;
  return ((last.close - base.close) / base.close) * 100;
}

/** "+1.20%" in the UI's language ("+1,20%" in Turkish), with a real minus sign. */
export function signedPercent(n: number): string {
  return `${n >= 0 ? '+' : '−'}${Math.abs(n).toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
}

/**
 * The change of the bar at `time` from the close before it (from its open for the first bar), a
 * percentage; null for a bar not in `candles` (oldest first). The phone's short legend shows it.
 */
export function barChange(candles: readonly Candle[], time: number): number | null {
  let lo = 0;
  let hi = candles.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (candles[mid].time < time) lo = mid + 1;
    else if (candles[mid].time > time) hi = mid - 1;
    else {
      const base = mid > 0 ? candles[mid - 1].close : candles[mid].open;
      return base ? ((candles[mid].close - base) / base) * 100 : null;
    }
  }
  return null;
}
