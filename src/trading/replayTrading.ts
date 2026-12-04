import { createSeriesMarkers, LineStyle, type IPriceLine, type ISeriesMarkersPluginApi, type SeriesMarker, type Time } from 'lightweight-charts';
import type { ChartController } from '../chart/ChartController';
import { PaperAccount, rMultiple, type NewOrder, type Trade } from './engine';
import { loadTrading, saveTrading, type TradingSession } from './sessions';

interface Host {
  cc: ChartController;
  /** The chart's source, symbol and timeframe. */
  chart: () => { providerId: string; symbol: string; timeframe: string };
}

/** "+1.5R", "−1R", "0R". */
export function formatR(r: number): string {
  const v = Math.round(r * 100) / 100;
  if (v === 0) return '0R';
  return `${v > 0 ? '+' : '−'}${Math.abs(v)}R`;
}

/** "+$150", "−$100". */
export function formatMoney(v: number): string {
  const n = Math.round(v * 100) / 100;
  const text = Math.abs(n).toLocaleString(undefined, { maximumFractionDigits: 2 });
  return `${n > 0 ? '+' : n < 0 ? '−' : ''}$${text}`;
}

/**
 * Trading during bar replay: one session per replay run and symbol. Orders go to a
 * PaperAccount; each replay step goes through it, and the chart shows the orders and
 * positions as lines (entry, stop, target) and the fills and exits as marks.
 *
 * Sessions are saved with their trades. One still running is saved too, so closing the app
 * mid-replay loses nothing: the next start closes its positions at the last price it saw.
 */
export class ReplayTrading {
  private store = loadTrading();
  private account: PaperAccount | null = null;
  private session: (TradingSession & { live?: boolean; lastPrice?: number }) | null = null;
  private lines: IPriceLine[] = [];
  private readonly markers: ISeriesMarkersPluginApi<Time>;
  private readonly listeners = new Set<() => void>();

  constructor(private readonly host: Host) {
    this.markers = createSeriesMarkers(host.cc.candles, []);
    this.finishLeftOver();
    // Leaving the page ends the session properly (positions closed at the last price).
    window.addEventListener('pagehide', () => this.end());
  }

  /** Dollars risked per trade (remembered). */
  get risk(): number {
    return this.store.risk;
  }

  set risk(v: number) {
    if (!(v > 0) || v === this.store.risk) return;
    this.store.risk = v;
    saveTrading(this.store);
  }

  /** The running session's trades (none outside replay). */
  get trades(): readonly Trade[] {
    return this.account?.trades ?? [];
  }

  get current(): TradingSession | null {
    return this.session;
  }

  /** Finished sessions, newest first. */
  get pastSessions(): TradingSession[] {
    return this.store.sessions.filter((s) => s !== this.session).reverse();
  }

  /** The price trades go by now: the last close on the chart. */
  get price(): number | undefined {
    return this.host.cc.lastCandle?.close;
  }

  onChange(fn: () => void): void {
    this.listeners.add(fn);
  }

  private changed(save = true): void {
    if (save) this.persist();
    this.render();
    for (const fn of this.listeners) fn();
  }

  // --- orders ------------------------------------------------------------------

  /** Places an order now (market) or at a price; throws with a message for the person. */
  place(o: NewOrder): Trade {
    const last = this.host.cc.lastCandle;
    if (!last) throw new Error('No bars on the chart.');
    const account = this.account ?? new PaperAccount();
    const t = account.place(o, last.time, last.close);
    if (!this.account) this.begin(account);
    this.risk = o.risk;
    this.changed();
    return t;
  }

  modify(id: string, change: { sl?: number; tp?: number | null; price?: number }): void {
    if (!this.account || this.price === undefined) return;
    this.account.modify(id, change, this.price);
    this.changed();
  }

  /** Closes a position at the current price, or cancels a pending order. */
  close(id: string): void {
    const last = this.host.cc.lastCandle;
    if (!this.account || !last) return;
    this.account.close(id, last.time, last.close);
    this.changed();
  }

  // --- replay ------------------------------------------------------------------

  /** A new replay bar. */
  onBar(bar: { time: number; open: number; high: number; low: number; close: number }): void {
    if (!this.account || !this.session) return;
    this.session.to = bar.time;
    this.session.lastPrice = bar.close;
    const events = this.account.onBar(bar);
    // Saved when something happened; otherwise only the lines move (an open trade's R).
    this.changed(events.length > 0);
  }

  /** After the chart loaded other bars: a different symbol ends the session. */
  chartChanged(): void {
    const s = this.session;
    if (!s) return this.render();
    const { providerId, symbol } = this.host.chart();
    if (s.providerId !== providerId || s.symbol !== symbol) this.end();
    else this.render();
  }

  /** Ends the session: positions closed at the last price, pending orders cancelled, saved. */
  end(): void {
    const s = this.session;
    if (!s || !this.account) return;
    if (s.lastPrice !== undefined) this.account.closeAll(s.to, s.lastPrice);
    s.live = false;
    delete s.lastPrice;
    this.account = null;
    this.session = null;
    this.changed();
  }

  deleteSession(id: string): void {
    this.store.sessions = this.store.sessions.filter((s) => s.id !== id || s === this.session);
    saveTrading(this.store);
    for (const fn of this.listeners) fn();
  }

  private begin(account: PaperAccount): void {
    const { providerId, symbol, timeframe } = this.host.chart();
    const last = this.host.cc.lastCandle!;
    this.account = account;
    this.session = {
      id: `s${Date.now().toString(36)}`,
      providerId,
      symbol,
      timeframe,
      from: last.time,
      to: last.time,
      playedAt: Date.now(),
      trades: account.trades,
      live: true,
      lastPrice: last.close,
    };
    this.store.sessions.push(this.session);
  }

  private persist(): void {
    if (this.session && this.host.cc.lastCandle) {
      this.session.to = Math.max(this.session.to, this.host.cc.lastCandle.time);
      this.session.lastPrice = this.host.cc.lastCandle.close;
    }
    saveTrading(this.store);
  }

  /** A session still running when the app last closed: finish it at the last price it saw. */
  private finishLeftOver(): void {
    let changed = false;
    for (const s of this.store.sessions as (TradingSession & { live?: boolean; lastPrice?: number })[]) {
      if (!s.live) continue;
      if (s.lastPrice !== undefined) new PaperAccount(s.trades).closeAll(s.to, s.lastPrice);
      s.live = false;
      delete s.lastPrice;
      changed = true;
    }
    this.store.sessions = this.store.sessions.filter((s) => s.trades.length > 0);
    if (changed) saveTrading(this.store);
  }

  // --- on the chart --------------------------------------------------------------

  private render(): void {
    const cc = this.host.cc;
    for (const l of this.lines) cc.candles.removePriceLine(l);
    this.lines = [];
    const trades = this.account?.trades ?? [];
    const up = cc.appearance.upColor;
    const down = cc.appearance.downColor;
    const price = this.price;

    for (const t of trades) {
      if (t.status !== 'open' && t.status !== 'pending') continue;
      const long = t.side === 'buy';
      const name = t.status === 'pending' ? `${long ? 'Buy' : 'Sell'} ${t.kind}` : long ? 'Long' : 'Short';
      const open = t.status === 'open' && price !== undefined ? ` ${formatR(rMultiple(t, price))}` : '';
      this.lines.push(
        cc.candles.createPriceLine({
          price: t.status === 'open' ? t.entryPrice! : t.price,
          color: long ? up : down,
          lineWidth: 1,
          lineStyle: t.status === 'pending' ? LineStyle.Dashed : LineStyle.Solid,
          axisLabelVisible: true,
          title: `${name}${open}`,
        }),
        cc.candles.createPriceLine({ price: t.sl, color: down, lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: true, title: 'SL' }),
      );
      if (t.tp !== undefined) {
        this.lines.push(cc.candles.createPriceLine({ price: t.tp, color: up, lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: true, title: 'TP' }));
      }
    }

    // Fills and exits, on the bar they happened in (at this timeframe) and at their price.
    const times = cc.allCandles().map((c) => c.time);
    const barOf = (time: number): number | null => {
      let lo = 0;
      let hi = times.length - 1;
      if (hi < 0 || time < times[0]) return null;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (times[mid] <= time) lo = mid;
        else hi = mid - 1;
      }
      return times[lo];
    };
    const marks: SeriesMarker<Time>[] = [];
    for (const t of trades) {
      const long = t.side === 'buy';
      if (t.entryTime !== undefined && t.entryPrice !== undefined) {
        const at = barOf(t.entryTime);
        if (at !== null)
          marks.push({
            time: at as Time,
            position: long ? 'atPriceBottom' : 'atPriceTop',
            price: t.entryPrice,
            shape: long ? 'arrowUp' : 'arrowDown',
            color: long ? up : down,
          });
      }
      if (t.status === 'closed' && t.exitTime !== undefined && t.exitPrice !== undefined) {
        const at = barOf(t.exitTime);
        const r = rMultiple(t);
        if (at !== null)
          marks.push({
            time: at as Time,
            position: 'atPriceMiddle',
            price: t.exitPrice,
            shape: 'circle',
            color: r >= 0 ? up : down,
            text: formatR(r),
          });
      }
    }
    marks.sort((a, b) => (a.time as number) - (b.time as number));
    this.markers.setMarkers(marks);
  }
}
