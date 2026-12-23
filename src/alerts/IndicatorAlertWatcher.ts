import { PERIOD_TIMEFRAME, periodBarsBehind, type LevelPeriod } from '../indicators/levels';
import { getProvider } from '../providers';
import { TF_SECONDS, type Candle } from '../types';
import type { AlertManager, PriceAlert } from './AlertManager';
import { alertLineValues, alertPeriods, crossed, operandAt, type IndicatorAlertSpec } from './indicatorAlerts';

/** Bars kept per symbol and timeframe: enough for the longest usual average (200) to settle. */
const MAX_BARS = 1500;
/** After a failed fetch, asking again waits this long. */
const RETRY_MS = 60_000;
/** At most this often, a period's bars (for PDH/PDL…) are fetched again when they are behind. */
const PERIOD_REFETCH_MS = 30_000;

/** The bars of one symbol and timeframe that alerts wait on, kept live. */
interface Feed {
  providerId: string;
  symbol: string;
  timeframe: IndicatorAlertSpec['timeframe'];
  candles: Candle[];
  stop?: () => void;
  /** The source's day, week and month bars, for alerts on the previous highs and lows. */
  periods: Map<LevelPeriod, { bars: Candle[]; at: number; failed?: boolean }>;
  fetching: Set<LevelPeriod>;
  closed: boolean;
}

const feedKey = (a: PriceAlert) => `${a.providerId}:${a.symbol}:${a.indicator!.timeframe}`;

/**
 * Checks the indicator alerts: one live feed of bars per symbol and timeframe they are on,
 * whatever the chart shows. On every price an alert's indicator is worked out again on those
 * bars (a few thousand steps) and its condition checked against the last time; an alert that
 * waits for the bar to close is checked once per bar, on the closed bar.
 */
export class IndicatorAlertWatcher {
  private feeds = new Map<string, Feed>();
  /** Per alert: its left side less its right side when last checked (for crossings as they happen). */
  private last = new Map<string, number>();

  constructor(private readonly alerts: AlertManager) {
    alerts.onChange(() => this.sync());
    this.sync();
  }

  private active(): PriceAlert[] {
    return this.alerts.all.filter((a) => a.indicator && !a.triggeredAt);
  }

  private sync(): void {
    const active = this.active();
    const needed = new Set(active.map(feedKey));
    for (const [key, feed] of this.feeds) {
      if (needed.has(key)) continue;
      feed.closed = true;
      feed.stop?.();
      this.feeds.delete(key);
    }
    for (const a of active) {
      if (!this.feeds.has(feedKey(a))) this.open(a);
    }
    // A re-armed alert starts afresh: no crossing from before it was armed.
    const ids = new Set(active.map((a) => a.id));
    for (const id of this.last.keys()) if (!ids.has(id)) this.last.delete(id);
  }

  private open(a: PriceAlert): void {
    const spec = a.indicator!;
    const provider = getProvider(a.providerId);
    if (provider.id !== a.providerId || !provider.subscribe) return;
    const feed: Feed = { providerId: a.providerId, symbol: a.symbol, timeframe: spec.timeframe, candles: [], periods: new Map(), fetching: new Set(), closed: false };
    this.feeds.set(feedKey(a), feed);
    const load = () => {
      provider.getCandles(a.symbol, spec.timeframe, { for: 'alert' }).then(
        (candles) => {
          if (feed.closed) return;
          feed.candles = candles.slice(-MAX_BARS);
          feed.stop ??= provider.subscribe!(a.symbol, spec.timeframe, (c) => this.onCandle(feed, c, load));
          this.check(feed, false);
        },
        () => {
          if (!feed.closed) setTimeout(load, RETRY_MS);
        },
      );
    };
    load();
  }

  private onCandle(feed: Feed, c: Candle, reload: () => void): void {
    const bars = feed.candles;
    const last = bars[bars.length - 1];
    let newBar = false;
    if (!last || c.time > last.time) {
      // Bars missed in between (the connection dropped): fetch them, then go on from there.
      if (last && c.time - last.time > 1.5 * TF_SECONDS[feed.timeframe] && feed.timeframe !== '1M' && !gapIsQuiet(last.time, c.time)) {
        bars.push(c);
        reload();
        return;
      }
      bars.push(c);
      if (bars.length > MAX_BARS) bars.shift();
      newBar = true;
    } else if (c.time === last.time) bars[bars.length - 1] = c;
    else return; // an old bar
    this.check(feed, newBar);
  }

  private check(feed: Feed, newBar: boolean): void {
    const bars = feed.candles;
    const n = bars.length;
    if (n < 2) return;
    for (const a of this.active()) {
      if (feedKey(a) !== `${feed.providerId}:${feed.symbol}:${feed.timeframe}`) continue;
      const spec = a.indicator!;
      const periods = this.periodBars(feed, spec);
      const lines = alertLineValues(spec.config, spec.timeframe, bars, periods);
      const diff = (i: number): number | null => {
        const l = operandAt(spec.left, i, bars, lines);
        const r = operandAt(spec.right, i, bars, lines);
        return l === null || r === null ? null : l - r;
      };
      if (spec.onClose) {
        // The bar that just closed against the one before it.
        if (!newBar || n < 3) continue;
        const before = diff(n - 3);
        const now = diff(n - 2);
        if (before !== null && now !== null && crossed(spec.op, before, now)) this.alerts.fire(a.id, operandAt(spec.left, n - 2, bars, lines)!);
        continue;
      }
      const now = diff(n - 1);
      if (now === null) continue;
      const before = this.last.get(a.id);
      this.last.set(a.id, now);
      if (before !== undefined && crossed(spec.op, before, now)) this.alerts.fire(a.id, operandAt(spec.left, n - 1, bars, lines)!);
    }
  }

  /** The period bars a levels alert needs, fetched (again, when behind) as they are asked for. */
  private periodBars(feed: Feed, spec: IndicatorAlertSpec): Map<LevelPeriod, Candle[]> {
    const out = new Map<LevelPeriod, Candle[]>();
    const lastTime = feed.candles[feed.candles.length - 1]?.time ?? 0;
    for (const period of alertPeriods(spec)) {
      const kept = feed.periods.get(period);
      const age = kept ? Date.now() - kept.at : 0;
      const stale = !kept || (kept.failed ? age >= RETRY_MS : periodBarsBehind(period, kept.bars, lastTime) && age >= PERIOD_REFETCH_MS);
      if (stale && !feed.fetching.has(period)) {
        feed.fetching.add(period);
        const done = (bars: Candle[], failed = false) => {
          feed.fetching.delete(period);
          if (feed.closed) return;
          feed.periods.set(period, { bars: [...bars].sort((x, y) => x.time - y.time), at: Date.now(), failed });
        };
        getProvider(feed.providerId)
          .getCandles(feed.symbol, PERIOD_TIMEFRAME[period], { for: 'alert' })
          .then(done, () => done([], true));
      }
      if (kept) out.set(period, kept.bars);
    }
    return out;
  }
}

/** A gap over a weekend (markets closed from Friday evening to Sunday evening, UTC) is not missed bars. */
function gapIsQuiet(from: number, to: number): boolean {
  const day = (t: number) => new Date(t * 1000).getUTCDay();
  return to - from < 4 * 86400 && (day(from) === 5 || day(from) === 6 || day(to) === 0 || day(to) === 1);
}
