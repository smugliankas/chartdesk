import { barCloseTime } from '../chart/countdown';
import type { Candle, Timeframe } from '../types';

/**
 * Synced replay: the bars a panel shows while the replay on the first panel is at `clock` (the
 * close time of the replay's last bar). Every bar that had closed by then; and the bar still
 * forming at that time, built from `finer` (the replay's own bars, when they are the same
 * symbol on a shorter timeframe), as TradingView does. Without finer bars the forming bar is
 * left out: its high, low and close would give away what comes next.
 */
export function barsByClock(full: readonly Candle[], tf: Timeframe, clock: number, finer?: readonly Candle[] | null): Candle[] {
  let n = 0;
  while (n < full.length && barCloseTime(full[n].time, tf) <= clock) n++;
  const bars = full.slice(0, n);
  const next = full[n];
  if (!finer?.length || !next || next.time >= clock) return bars;
  const from = next.time;
  let forming: Candle | null = null;
  for (const c of finer) {
    if (c.time < from || c.time >= clock) continue;
    if (!forming) forming = { time: from, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume ?? 0 };
    else {
      forming.high = Math.max(forming.high, c.high);
      forming.low = Math.min(forming.low, c.low);
      forming.close = c.close;
      forming.volume = (forming.volume ?? 0) + (c.volume ?? 0);
    }
  }
  if (forming) bars.push(forming);
  return bars;
}

/** Whether the bars on hand reach back to the clock (else older ones are fetched first). */
export function coversClock(full: readonly Candle[], tf: Timeframe, clock: number): boolean {
  return full.length > 0 && barCloseTime(full[0].time, tf) <= clock;
}
