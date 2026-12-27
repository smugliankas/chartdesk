import { TIMEFRAMES, type Timeframe } from '../types';

/**
 * The timeframes the phone's header shows as buttons of their own (one tap, no menu): the ones
 * picked last, the chart's own always among them, in the usual order (1m … 1M) so that they keep
 * their places. The rest stay in the timeframe menu.
 */

/** Before anything was picked: the ones an intraday trader switches between most, then the rest. */
const FILL: readonly Timeframe[] = ['15m', '1h', '4h', '5m', '1d', '1m', '30m', '1w', '1M'];

const KEY = 'chartdesk:quickTimeframes';

/** The last picked first, without repeats, at most `n`. */
export function withPicked(recent: readonly Timeframe[], picked: Timeframe, n: number): Timeframe[] {
  return [picked, ...recent.filter((tf) => tf !== picked)].slice(0, n);
}

/** The `n` buttons for a chart on `current`, in the usual order. */
export function quickTimeframes(recent: readonly Timeframe[], current: Timeframe, n: number): Timeframe[] {
  const known = recent.filter((tf) => TIMEFRAMES.includes(tf));
  const pool = withPicked([...known, ...FILL.filter((tf) => !known.includes(tf))], current, n);
  return TIMEFRAMES.filter((tf) => pool.includes(tf));
}

export function loadRecentTimeframes(): Timeframe[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(raw) ? raw.filter((tf): tf is Timeframe => TIMEFRAMES.includes(tf as Timeframe)) : [];
  } catch {
    return [];
  }
}

export function saveRecentTimeframes(list: readonly Timeframe[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}
